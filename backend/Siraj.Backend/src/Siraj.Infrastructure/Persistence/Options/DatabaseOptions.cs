namespace Siraj.Infrastructure.Persistence.Options;

/// <summary>
/// Configuration settings for the PostgreSQL database integration.
/// Connection strings must be supplied externally via environment variables or user secrets.
/// </summary>
public sealed class DatabaseOptions
{
    public const string SectionName = "Database";

    public string Provider { get; set; } = "PostgreSQL";
    public string ConnectionStringName { get; set; } = "DefaultConnection";
    public int CommandTimeoutSeconds { get; set; } = 30;
    public bool EnableDetailedErrors { get; set; }
    public bool EnableSensitiveDataLogging { get; set; }
}
