using Microsoft.Extensions.Options;
using OpenIddict.Abstractions;
using Siraj.Api.Extensions;
using Siraj.Api.Options;
using Siraj.Infrastructure.Persistence;
using static OpenIddict.Abstractions.OpenIddictConstants;

namespace Siraj.Api.Services;

public sealed class OpenIddictSeederHostedService : IHostedService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly IHostEnvironment _environment;
    private readonly IOptions<OpenIddictAuthOptions> _authOptions;
    private readonly ILogger<OpenIddictSeederHostedService> _logger;

    public OpenIddictSeederHostedService(
        IServiceProvider serviceProvider,
        IHostEnvironment environment,
        IOptions<OpenIddictAuthOptions> authOptions,
        ILogger<OpenIddictSeederHostedService> logger)
    {
        _serviceProvider = serviceProvider;
        _environment = environment;
        _authOptions = authOptions;
        _logger = logger;
    }

    public async Task StartAsync(CancellationToken cancellationToken)
    {
        using var scope = _serviceProvider.CreateScope();
        var dbContext = scope.ServiceProvider.GetService<SirajDbContext>();
        if (dbContext is null)
        {
            _logger.LogWarning("Skipping OpenIddict seeding because SirajDbContext is not configured.");
            return;
        }

        var scopeManager = scope.ServiceProvider.GetRequiredService<IOpenIddictScopeManager>();
        var applicationManager = scope.ServiceProvider.GetRequiredService<IOpenIddictApplicationManager>();

        await SeedApiScopeAsync(scopeManager, cancellationToken);
        await SeedWebBffClientAsync(applicationManager, cancellationToken);
        await SeedAndroidClientAsync(applicationManager, cancellationToken);
    }

    public Task StopAsync(CancellationToken cancellationToken) => Task.CompletedTask;

    private static async Task SeedApiScopeAsync(
        IOpenIddictScopeManager scopeManager,
        CancellationToken cancellationToken)
    {
        var descriptor = new OpenIddictScopeDescriptor
        {
            Name = OpenIddictServiceExtensions.ApiScopeName,
            DisplayName = "SIRAJ API Access",
            Description = "Access to protected SIRAJ backend resources.",
            Resources = { OpenIddictServiceExtensions.ApiResourceName }
        };

        var existing = await scopeManager.FindByNameAsync(OpenIddictServiceExtensions.ApiScopeName, cancellationToken);
        if (existing is null)
        {
            await scopeManager.CreateAsync(descriptor, cancellationToken);
        }
        else
        {
            await scopeManager.UpdateAsync(existing, descriptor, cancellationToken);
        }
    }

    private async Task SeedWebBffClientAsync(
        IOpenIddictApplicationManager applicationManager,
        CancellationToken cancellationToken)
    {
        var clientConfig = _authOptions.Value.Clients.WebBff;
        var redirectUris = ResolveUris(
            clientConfig.RedirectUris,
            _environment.IsDevelopment() ? ["http://localhost:3000/api/auth/callback"] : []);
        var postLogoutUris = ResolveUris(
            clientConfig.PostLogoutRedirectUris,
            _environment.IsDevelopment() ? ["http://localhost:3000/"] : []);

        if (string.IsNullOrWhiteSpace(clientConfig.ClientSecret))
        {
            _logger.LogWarning(
                "Skipping seeding confidential client '{ClientId}' because ClientSecret is not configured.",
                clientConfig.ClientId);
            return;
        }

        if (redirectUris.Count == 0)
        {
            _logger.LogWarning(
                "Skipping seeding client '{ClientId}' because no RedirectUris are configured.",
                clientConfig.ClientId);
            return;
        }

        var descriptor = new OpenIddictApplicationDescriptor
        {
            ClientId = clientConfig.ClientId,
            ClientSecret = clientConfig.ClientSecret,
            ClientType = ClientTypes.Confidential,
            ConsentType = ConsentTypes.Implicit,
            DisplayName = "SIRAJ Website BFF",
            Permissions =
            {
                Permissions.Endpoints.Authorization,
                Permissions.Endpoints.Token,
                Permissions.Endpoints.Revocation,
                Permissions.Endpoints.EndSession,
                Permissions.GrantTypes.AuthorizationCode,
                Permissions.GrantTypes.RefreshToken,
                Permissions.ResponseTypes.Code,
                Permissions.Prefixes.Scope + Scopes.OpenId,
                Permissions.Prefixes.Scope + Scopes.Profile,
                Permissions.Prefixes.Scope + Scopes.Email,
                Permissions.Prefixes.Scope + Scopes.OfflineAccess,
                Permissions.Prefixes.Scope + OpenIddictServiceExtensions.ApiScopeName
            },
            Requirements =
            {
                Requirements.Features.ProofKeyForCodeExchange
            }
        };

        foreach (var uri in redirectUris) descriptor.RedirectUris.Add(uri);
        foreach (var uri in postLogoutUris) descriptor.PostLogoutRedirectUris.Add(uri);

        await UpsertApplicationAsync(applicationManager, descriptor, cancellationToken);
    }

    private async Task SeedAndroidClientAsync(
        IOpenIddictApplicationManager applicationManager,
        CancellationToken cancellationToken)
    {
        var clientConfig = _authOptions.Value.Clients.Android;
        var redirectUris = ResolveUris(
            clientConfig.RedirectUris,
            _environment.IsDevelopment() ? ["com.siraj.app://auth/callback"] : []);
        var postLogoutUris = ResolveUris(
            clientConfig.PostLogoutRedirectUris,
            _environment.IsDevelopment() ? ["com.siraj.app://auth/logout"] : []);

        if (redirectUris.Count == 0)
        {
            _logger.LogWarning(
                "Skipping seeding client '{ClientId}' because no RedirectUris are configured.",
                clientConfig.ClientId);
            return;
        }

        var descriptor = new OpenIddictApplicationDescriptor
        {
            ClientId = clientConfig.ClientId,
            ClientType = ClientTypes.Public,
            ConsentType = ConsentTypes.Implicit,
            DisplayName = "SIRAJ Android App",
            Permissions =
            {
                Permissions.Endpoints.Authorization,
                Permissions.Endpoints.Token,
                Permissions.Endpoints.Revocation,
                Permissions.Endpoints.EndSession,
                Permissions.GrantTypes.AuthorizationCode,
                Permissions.GrantTypes.RefreshToken,
                Permissions.ResponseTypes.Code,
                Permissions.Prefixes.Scope + Scopes.OpenId,
                Permissions.Prefixes.Scope + Scopes.Profile,
                Permissions.Prefixes.Scope + Scopes.Email,
                Permissions.Prefixes.Scope + Scopes.OfflineAccess,
                Permissions.Prefixes.Scope + OpenIddictServiceExtensions.ApiScopeName
            },
            Requirements =
            {
                Requirements.Features.ProofKeyForCodeExchange
            }
        };

        foreach (var uri in redirectUris) descriptor.RedirectUris.Add(uri);
        foreach (var uri in postLogoutUris) descriptor.PostLogoutRedirectUris.Add(uri);

        await UpsertApplicationAsync(applicationManager, descriptor, cancellationToken);
    }

    private static async Task UpsertApplicationAsync(
        IOpenIddictApplicationManager applicationManager,
        OpenIddictApplicationDescriptor descriptor,
        CancellationToken cancellationToken)
    {
        var existing = await applicationManager.FindByClientIdAsync(descriptor.ClientId!, cancellationToken);
        if (existing is null)
        {
            await applicationManager.CreateAsync(descriptor, cancellationToken);
        }
        else
        {
            await applicationManager.UpdateAsync(existing, descriptor, cancellationToken);
        }
    }

    private static List<Uri> ResolveUris(string[] configured, string[] devFallback)
    {
        var raw = configured.Length > 0 ? configured : devFallback;
        var result = new List<Uri>();

        foreach (var item in raw)
        {
            if (Uri.TryCreate(item, UriKind.Absolute, out var uri))
            {
                result.Add(uri);
            }
        }

        return result;
    }
}
