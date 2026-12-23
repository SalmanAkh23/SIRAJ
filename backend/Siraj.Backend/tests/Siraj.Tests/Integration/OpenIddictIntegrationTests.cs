using System.Net;
using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;
using Siraj.Api.Services;
using Siraj.Infrastructure.Persistence;

namespace Siraj.Tests.Integration;

public sealed class OpenIddictIntegrationTests : IClassFixture<OpenIddictIntegrationTests.SirajAuthWebFactory>
{
    private const string TestBffClientSecret = "test-only-bff-secret-value-2026";
    private readonly SirajAuthWebFactory _factory;

    public OpenIddictIntegrationTests(SirajAuthWebFactory factory)
    {
        _factory = factory;
    }

    public sealed class SirajAuthWebFactory : WebApplicationFactory<Program>
    {
        private readonly string _dbName = $"siraj_oidc_test_{Guid.NewGuid():N}";

        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            builder.UseEnvironment("Development");

            builder.ConfigureAppConfiguration((_, config) =>
            {
                config.AddInMemoryCollection(new Dictionary<string, string?>
                {
                    ["ConnectionStrings:DefaultConnection"] = string.Empty,
                    ["OpenIddict:Clients:WebBff:ClientSecret"] = TestBffClientSecret
                });
            });

            builder.ConfigureServices(services =>
            {
                services.RemoveAll<DbContextOptions<SirajDbContext>>();
                services.RemoveAll<SirajDbContext>();

                var efConfigDescriptors = services
                    .Where(d => d.ServiceType.FullName?.Contains("IDbContextOptionsConfiguration", StringComparison.Ordinal) == true)
                    .ToList();
                foreach (var descriptor in efConfigDescriptors)
                {
                    services.Remove(descriptor);
                }

                services.AddDbContext<SirajDbContext>(options =>
                {
                    options.UseInMemoryDatabase(_dbName);
                    options.UseOpenIddict<Guid>();
                });
            });
        }
    }

    [Fact]
    public async Task DiscoveryDocument_ExposesRequiredEndpointsAndPkceS256()
    {
        using var client = _factory.CreateClient();
        var response = await client.GetAsync("/.well-known/openid-configuration");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);

        using var doc = JsonDocument.Parse(await response.Content.ReadAsStringAsync());
        var root = doc.RootElement;

        Assert.EndsWith("/connect/authorize", root.GetProperty("authorization_endpoint").GetString());
        Assert.EndsWith("/connect/token", root.GetProperty("token_endpoint").GetString());
        Assert.EndsWith("/connect/userinfo", root.GetProperty("userinfo_endpoint").GetString());
        Assert.EndsWith("/connect/revocation", root.GetProperty("revocation_endpoint").GetString());
        Assert.EndsWith("/connect/logout", root.GetProperty("end_session_endpoint").GetString());

        var codeChallengeMethods = root.GetProperty("code_challenge_methods_supported")
            .EnumerateArray()
            .Select(x => x.GetString())
            .ToArray();
        Assert.Contains("S256", codeChallengeMethods);

        var scopes = root.GetProperty("scopes_supported")
            .EnumerateArray()
            .Select(x => x.GetString())
            .ToArray();
        Assert.Contains("siraj_api", scopes);
    }

    [Fact]
    public async Task Authorize_RejectsMissingOrPlainPkce()
    {
        using var client = _factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false
        });

        var missingPkce = await client.GetAsync(
            "/connect/authorize?client_id=siraj-android&redirect_uri=com.siraj.app%3A%2F%2Fauth%2Fcallback&response_type=code&scope=openid");
        Assert.Equal(HttpStatusCode.BadRequest, missingPkce.StatusCode);

        var plainPkce = await client.GetAsync(
            "/connect/authorize?client_id=siraj-android&redirect_uri=com.siraj.app%3A%2F%2Fauth%2Fcallback&response_type=code&scope=openid&code_challenge=abc123&code_challenge_method=plain");
        Assert.Equal(HttpStatusCode.BadRequest, plainPkce.StatusCode);
    }

    [Fact]
    public async Task FullOidcLifecycle_EmailConfirmation_Pkce_CookieVsBearer_Rotation_Reuse_And_Revocation()
    {
        var email = $"user_{Guid.NewGuid():N}@siraj.test";
        const string password = "SirajPassword123";

        using var client = _factory.CreateClient(new WebApplicationFactoryClientOptions
        {
            AllowAutoRedirect = false,
            HandleCookies = true
        });

        // 1. Register user via Razor Page (token must NOT leak in HTTP response)
        var registerPage = await client.GetAsync("/Account/Register");
        Assert.Equal(HttpStatusCode.OK, registerPage.StatusCode);
        var registerHtml = await registerPage.Content.ReadAsStringAsync();
        var registerAntiforgery = ExtractAntiforgeryToken(registerHtml);

        var registerResponse = await client.PostAsync("/Account/Register", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["__RequestVerificationToken"] = registerAntiforgery,
            ["Input.Email"] = email,
            ["Input.Username"] = $"ustadz_{Guid.NewGuid():N}"[..16],
            ["Input.Password"] = password
        }));
        Assert.Equal(HttpStatusCode.OK, registerResponse.StatusCode);
        var registerResultHtml = await registerResponse.Content.ReadAsStringAsync();
        Assert.Contains("Registrasi berhasil", registerResultHtml);
        Assert.DoesNotContain("ConfirmEmail?userId=", registerResultHtml);

        // 2. Login before email confirmation must NOT succeed (RequireConfirmedEmail = true)
        var unconfirmedLoginPage = await client.GetAsync("/Account/Login");
        var unconfirmedLoginToken = ExtractAntiforgeryToken(await unconfirmedLoginPage.Content.ReadAsStringAsync());
        var unconfirmedLogin = await client.PostAsync("/Account/Login", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["__RequestVerificationToken"] = unconfirmedLoginToken,
            ["Input.Email"] = email,
            ["Input.Password"] = password
        }));
        Assert.Equal(HttpStatusCode.OK, unconfirmedLogin.StatusCode);
        Assert.Contains("Email belum terkonfirmasi", await unconfirmedLogin.Content.ReadAsStringAsync());

        // 3. Confirm email using Development Outbox link
        var outbox = _factory.Services.GetRequiredService<IEmailVerificationOutbox>();
        var outboxItem = outbox.GetDevelopmentMessages().LastOrDefault(m => m.Email == email);
        Assert.NotNull(outboxItem);

        var confirmUri = new Uri(outboxItem.ConfirmationUrl);
        var confirmResponse = await client.GetAsync(confirmUri.PathAndQuery);
        Assert.Equal(HttpStatusCode.OK, confirmResponse.StatusCode);
        Assert.Contains("Email berhasil dikonfirmasi", await confirmResponse.Content.ReadAsStringAsync());

        // 4. Login after confirmation succeeds and sets Identity cookie
        var loginPage = await client.GetAsync("/Account/Login");
        var loginToken = ExtractAntiforgeryToken(await loginPage.Content.ReadAsStringAsync());
        var loginPost = await client.PostAsync("/Account/Login", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["__RequestVerificationToken"] = loginToken,
            ["Input.Email"] = email,
            ["Input.Password"] = password
        }));
        Assert.Equal(HttpStatusCode.Redirect, loginPost.StatusCode);

        // 5. Cookie authentication alone must NOT authorize Bearer-protected API (/api/v1/auth/me)
        var cookieOnlyApiCall = await client.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, cookieOnlyApiCall.StatusCode);

        // 6. Authorization Code Flow + PKCE S256 for Android client
        var (verifier, challenge) = GeneratePkcePair();
        var authorizeUrl =
            $"/connect/authorize?client_id=siraj-android" +
            $"&redirect_uri={Uri.EscapeDataString("com.siraj.app://auth/callback")}" +
            $"&response_type=code" +
            $"&scope={Uri.EscapeDataString("openid profile email offline_access siraj_api")}" +
            $"&code_challenge={Uri.EscapeDataString(challenge)}" +
            $"&code_challenge_method=S256" +
            $"&state=xyz123";

        var authorizeResponse = await client.GetAsync(authorizeUrl);
        Assert.Equal(HttpStatusCode.Redirect, authorizeResponse.StatusCode);
        var location = authorizeResponse.Headers.Location?.ToString();
        Assert.NotNull(location);
        Assert.StartsWith("com.siraj.app://auth/callback", location);

        var code = ExtractQueryParam(location, "code");
        Assert.False(string.IsNullOrWhiteSpace(code));

        // 7. Wrong PKCE verifier must be rejected
        var wrongVerifierToken = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "authorization_code",
            ["client_id"] = "siraj-android",
            ["code"] = code,
            ["redirect_uri"] = "com.siraj.app://auth/callback",
            ["code_verifier"] = "wrong-verifier-value-that-does-not-match-challenge-123456"
        }));
        Assert.Equal(HttpStatusCode.BadRequest, wrongVerifierToken.StatusCode);

        // 8. Valid PKCE verifier issues access_token, refresh_token, id_token
        var tokenResponse = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "authorization_code",
            ["client_id"] = "siraj-android",
            ["code"] = code,
            ["redirect_uri"] = "com.siraj.app://auth/callback",
            ["code_verifier"] = verifier
        }));
        Assert.Equal(HttpStatusCode.OK, tokenResponse.StatusCode);

        using var tokenDoc = JsonDocument.Parse(await tokenResponse.Content.ReadAsStringAsync());
        var accessToken1 = tokenDoc.RootElement.GetProperty("access_token").GetString();
        var refreshToken1 = tokenDoc.RootElement.GetProperty("refresh_token").GetString();
        Assert.False(string.IsNullOrWhiteSpace(accessToken1));
        Assert.False(string.IsNullOrWhiteSpace(refreshToken1));

        // 9. Protected API accepts Bearer access_token
        using var bearerClient = _factory.CreateClient();
        bearerClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken1);
        var apiMeResponse = await bearerClient.GetAsync("/api/v1/auth/me");
        Assert.Equal(HttpStatusCode.OK, apiMeResponse.StatusCode);
        Assert.Contains(email, await apiMeResponse.Content.ReadAsStringAsync());

        // 10. UserInfo endpoint returns claims for Bearer token
        var userInfoResponse = await bearerClient.GetAsync("/connect/userinfo");
        Assert.Equal(HttpStatusCode.OK, userInfoResponse.StatusCode);
        using var userInfoDoc = JsonDocument.Parse(await userInfoResponse.Content.ReadAsStringAsync());
        Assert.Equal(email, userInfoDoc.RootElement.GetProperty("email").GetString());
        Assert.True(userInfoDoc.RootElement.GetProperty("email_verified").GetBoolean());

        // 11. Refresh token rotation issues a new refresh token
        var rotateResponse = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "refresh_token",
            ["client_id"] = "siraj-android",
            ["refresh_token"] = refreshToken1!
        }));
        Assert.Equal(HttpStatusCode.OK, rotateResponse.StatusCode);
        using var rotateDoc = JsonDocument.Parse(await rotateResponse.Content.ReadAsStringAsync());
        var refreshToken2 = rotateDoc.RootElement.GetProperty("refresh_token").GetString();
        Assert.False(string.IsNullOrWhiteSpace(refreshToken2));
        Assert.NotEqual(refreshToken1, refreshToken2);

        // 12. Reusing already-redeemed refreshToken1 must fail AND revoke refreshToken2
        var reuseResponse = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "refresh_token",
            ["client_id"] = "siraj-android",
            ["refresh_token"] = refreshToken1!
        }));
        Assert.Equal(HttpStatusCode.BadRequest, reuseResponse.StatusCode);

        var afterReuseResponse = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "refresh_token",
            ["client_id"] = "siraj-android",
            ["refresh_token"] = refreshToken2!
        }));
        Assert.Equal(HttpStatusCode.BadRequest, afterReuseResponse.StatusCode);

        // 13. Confidential BFF client flow + Revocation
        var (bffVerifier, bffChallenge) = GeneratePkcePair();
        var bffAuthorizeUrl =
            $"/connect/authorize?client_id=siraj-web-bff" +
            $"&redirect_uri={Uri.EscapeDataString("http://localhost:3000/api/auth/callback")}" +
            $"&response_type=code" +
            $"&scope={Uri.EscapeDataString("openid profile email offline_access siraj_api")}" +
            $"&code_challenge={Uri.EscapeDataString(bffChallenge)}" +
            $"&code_challenge_method=S256" +
            $"&state=bffstate";

        var bffAuthRes = await client.GetAsync(bffAuthorizeUrl);
        Assert.Equal(HttpStatusCode.Redirect, bffAuthRes.StatusCode);
        var bffCode = ExtractQueryParam(bffAuthRes.Headers.Location!.ToString(), "code");

        var bffTokenRes = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "authorization_code",
            ["client_id"] = "siraj-web-bff",
            ["client_secret"] = TestBffClientSecret,
            ["code"] = bffCode,
            ["redirect_uri"] = "http://localhost:3000/api/auth/callback",
            ["code_verifier"] = bffVerifier
        }));
        Assert.Equal(HttpStatusCode.OK, bffTokenRes.StatusCode);
        using var bffTokenDoc = JsonDocument.Parse(await bffTokenRes.Content.ReadAsStringAsync());
        var bffRefreshToken = bffTokenDoc.RootElement.GetProperty("refresh_token").GetString()!;

        var revokeRes = await client.PostAsync("/connect/revocation", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["client_id"] = "siraj-web-bff",
            ["client_secret"] = TestBffClientSecret,
            ["token"] = bffRefreshToken,
            ["token_type_hint"] = "refresh_token"
        }));
        Assert.Equal(HttpStatusCode.OK, revokeRes.StatusCode);

        var postRevokeRefresh = await client.PostAsync("/connect/token", new FormUrlEncodedContent(new Dictionary<string, string>
        {
            ["grant_type"] = "refresh_token",
            ["client_id"] = "siraj-web-bff",
            ["client_secret"] = TestBffClientSecret,
            ["refresh_token"] = bffRefreshToken
        }));
        Assert.Equal(HttpStatusCode.BadRequest, postRevokeRefresh.StatusCode);
    }

    private static (string Verifier, string Challenge) GeneratePkcePair()
    {
        var bytes = RandomNumberGenerator.GetBytes(32);
        var verifier = Base64UrlEncode(bytes);
        var hash = SHA256.HashData(Encoding.ASCII.GetBytes(verifier));
        var challenge = Base64UrlEncode(hash);
        return (verifier, challenge);
    }

    private static string Base64UrlEncode(byte[] data)
    {
        return Convert.ToBase64String(data)
            .TrimEnd('=')
            .Replace('+', '-')
            .Replace('/', '_');
    }

    private static string ExtractAntiforgeryToken(string html)
    {
        var match = Regex.Match(
            html,
            @"name=""__RequestVerificationToken""[^>]*value=""([^""]+)""",
            RegexOptions.IgnoreCase);
        Assert.True(match.Success, "Antiforgery token not found in HTML response.");
        return match.Groups[1].Value;
    }

    private static string ExtractQueryParam(string uri, string paramName)
    {
        var parsed = new Uri(uri);
        var query = parsed.Query.TrimStart('?')
            .Split('&', StringSplitOptions.RemoveEmptyEntries);
        foreach (var pair in query)
        {
            var parts = pair.Split('=', 2);
            if (parts.Length == 2 && parts[0] == paramName)
            {
                return Uri.UnescapeDataString(parts[1]);
            }
        }

        throw new InvalidOperationException($"Query parameter '{paramName}' was not found.");
    }
}
