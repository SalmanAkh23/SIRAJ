namespace Siraj.Api.Options;

public sealed class OpenIddictAuthOptions
{
    public const string SectionName = "OpenIddict";

    public OpenIddictCertificatesOptions Certificates { get; set; } = new();
    public OpenIddictClientsOptions Clients { get; set; } = new();
    public string[] AllowedCorsOrigins { get; set; } = [];
    public string[] TrustedProxies { get; set; } = [];
    public string[] TrustedNetworks { get; set; } = [];
}

public sealed class OpenIddictCertificatesOptions
{
    public CertificateSourceOptions? Signing { get; set; }
    public CertificateSourceOptions? Encryption { get; set; }
    public CertificateSourceOptions[] RolloverSigning { get; set; } = [];
    public CertificateSourceOptions[] RolloverEncryption { get; set; } = [];
}

public sealed class CertificateSourceOptions
{
    public string? Base64Pfx { get; set; }
    public string? PfxPath { get; set; }
    public string? Password { get; set; }
}

public sealed class OpenIddictClientsOptions
{
    public WebBffClientOptions WebBff { get; set; } = new();
    public AndroidClientOptions Android { get; set; } = new();
}

public sealed class WebBffClientOptions
{
    public string ClientId { get; set; } = "siraj-web-bff";
    public string? ClientSecret { get; set; }
    public string[] RedirectUris { get; set; } = [];
    public string[] PostLogoutRedirectUris { get; set; } = [];
}

public sealed class AndroidClientOptions
{
    public string ClientId { get; set; } = "siraj-android";
    public string[] RedirectUris { get; set; } = [];
    public string[] PostLogoutRedirectUris { get; set; } = [];
}
