using System.Net;
using System.Security.Cryptography.X509Certificates;
using Microsoft.AspNetCore.HttpOverrides;
using OpenIddict.Abstractions;
using OpenIddict.Server;
using Siraj.Api.Options;
using Siraj.Infrastructure.Persistence;
using static OpenIddict.Abstractions.OpenIddictConstants;

namespace Siraj.Api.Extensions;

public static class OpenIddictServiceExtensions
{
    public const string CorsPolicyName = "SirajCorsPolicy";
    public const string ApiScopeName = "siraj_api";
    public const string ApiResourceName = "siraj_api";

    public static IServiceCollection AddSirajOpenIddict(
        this IServiceCollection services,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        services.Configure<OpenIddictAuthOptions>(configuration.GetSection(OpenIddictAuthOptions.SectionName));
        var authOptions = configuration.GetSection(OpenIddictAuthOptions.SectionName).Get<OpenIddictAuthOptions>()
            ?? new OpenIddictAuthOptions();

        services.AddOpenIddict()
            .AddCore(options =>
            {
                options.UseEntityFrameworkCore()
                    .UseDbContext<SirajDbContext>()
                    .ReplaceDefaultEntities<Guid>();
            })
            .AddServer(options =>
            {
                options.SetAuthorizationEndpointUris("/connect/authorize")
                    .SetTokenEndpointUris("/connect/token")
                    .SetUserInfoEndpointUris("/connect/userinfo")
                    .SetRevocationEndpointUris("/connect/revocation")
                    .SetEndSessionEndpointUris("/connect/logout");

                options.AllowAuthorizationCodeFlow()
                    .AllowRefreshTokenFlow();

                options.RequireProofKeyForCodeExchange();

                options.SetAccessTokenLifetime(TimeSpan.FromMinutes(15))
                    .SetRefreshTokenLifetime(TimeSpan.FromDays(14))
                    .SetAuthorizationCodeLifetime(TimeSpan.FromMinutes(5))
                    .SetRefreshTokenReuseLeeway(TimeSpan.Zero);

                options.RegisterScopes(
                    Scopes.OpenId,
                    Scopes.Profile,
                    Scopes.Email,
                    Scopes.OfflineAccess,
                    ApiScopeName);

                // Enforce PKCE S256 specifically (reject plain challenge method).
                options.AddEventHandler<OpenIddictServerEvents.ValidateAuthorizationRequestContext>(builder =>
                    builder.UseInlineHandler(context =>
                    {
                        if (!string.Equals(
                            context.Request.CodeChallengeMethod,
                            CodeChallengeMethods.Sha256,
                            StringComparison.Ordinal))
                        {
                            context.Reject(
                                error: Errors.InvalidRequest,
                                description: "PKCE with code_challenge_method=S256 is required.");
                        }

                        return ValueTask.CompletedTask;
                    }));

                if (environment.IsDevelopment())
                {
                    options.AddDevelopmentEncryptionCertificate()
                        .AddDevelopmentSigningCertificate();
                }
                else
                {
                    ConfigureProductionCertificates(options, authOptions.Certificates);
                }

                var aspNetCoreBuilder = options.UseAspNetCore()
                    .EnableAuthorizationEndpointPassthrough()
                    .EnableUserInfoEndpointPassthrough()
                    .EnableEndSessionEndpointPassthrough()
                    .EnableStatusCodePagesIntegration();

                if (environment.IsDevelopment())
                {
                    aspNetCoreBuilder.DisableTransportSecurityRequirement();
                }
            })
            .AddValidation(options =>
            {
                options.UseLocalServer();
                options.UseAspNetCore();
            });

        services.ConfigureApplicationCookie(options =>
        {
            options.LoginPath = "/Account/Login";
            options.LogoutPath = "/Account/Logout";
            options.Cookie.HttpOnly = true;
            options.Cookie.SameSite = SameSiteMode.Lax;
            options.Cookie.SecurePolicy = environment.IsDevelopment()
                ? CookieSecurePolicy.SameAsRequest
                : CookieSecurePolicy.Always;
        });

        services.AddCors(options =>
        {
            options.AddPolicy(CorsPolicyName, policy =>
            {
                var origins = new HashSet<string>(StringComparer.OrdinalIgnoreCase)
                {
                    "https://localhost" // Capacitor Android WebView origin
                };

                if (environment.IsDevelopment())
                {
                    origins.Add("http://localhost:3000");
                }

                foreach (var origin in authOptions.AllowedCorsOrigins)
                {
                    if (!string.IsNullOrWhiteSpace(origin) && origin != "*")
                    {
                        origins.Add(origin.TrimEnd('/'));
                    }
                }

                policy.WithOrigins([.. origins])
                    .WithMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                    .WithHeaders("Content-Type", "Authorization")
                    .AllowCredentials();
            });
        });

        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders =
                ForwardedHeaders.XForwardedFor |
                ForwardedHeaders.XForwardedProto |
                ForwardedHeaders.XForwardedHost;

            options.KnownIPNetworks.Clear();
            options.KnownProxies.Clear();

            foreach (var proxy in authOptions.TrustedProxies)
            {
                if (IPAddress.TryParse(proxy, out var ip))
                {
                    options.KnownProxies.Add(ip);
                }
            }

            foreach (var network in authOptions.TrustedNetworks)
            {
                if (System.Net.IPNetwork.TryParse(network, out var parsedNetwork))
                {
                    options.KnownIPNetworks.Add(parsedNetwork);
                }
            }
        });

        return services;
    }

    private static void ConfigureProductionCertificates(
        OpenIddictServerBuilder options,
        OpenIddictCertificatesOptions certificates)
    {
        var primarySigning = LoadCertificate(certificates.Signing, "Signing");
        var primaryEncryption = LoadCertificate(certificates.Encryption, "Encryption");

        if (primarySigning.Thumbprint == primaryEncryption.Thumbprint)
        {
            throw new InvalidOperationException("Production signing and encryption certificates must be distinct.");
        }

        options.AddSigningCertificate(primarySigning);
        options.AddEncryptionCertificate(primaryEncryption);

        foreach (var rollover in certificates.RolloverSigning)
        {
            options.AddSigningCertificate(LoadCertificate(rollover, "RolloverSigning"));
        }

        foreach (var rollover in certificates.RolloverEncryption)
        {
            options.AddEncryptionCertificate(LoadCertificate(rollover, "RolloverEncryption"));
        }
    }

    private static X509Certificate2 LoadCertificate(CertificateSourceOptions? source, string purpose)
    {
        if (source is null)
        {
            throw new InvalidOperationException($"Missing OpenIddict production certificate configuration for '{purpose}'.");
        }

        if (!string.IsNullOrWhiteSpace(source.Base64Pfx))
        {
            var rawBytes = Convert.FromBase64String(source.Base64Pfx);
            return X509CertificateLoader.LoadPkcs12(
                rawBytes,
                source.Password,
                X509KeyStorageFlags.EphemeralKeySet);
        }

        if (!string.IsNullOrWhiteSpace(source.PfxPath))
        {
            return X509CertificateLoader.LoadPkcs12FromFile(
                source.PfxPath,
                source.Password,
                X509KeyStorageFlags.EphemeralKeySet);
        }

        throw new InvalidOperationException($"OpenIddict certificate '{purpose}' must specify Base64Pfx or PfxPath.");
    }
}
