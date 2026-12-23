using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Siraj.Application.Common.Interfaces;
using Siraj.Application.Features.System.Dtos;
using Siraj.Infrastructure.Persistence.Options;

namespace Siraj.Infrastructure.Persistence;

/// <summary>
/// Reports database provider readiness without exposing sensitive connection strings.
/// </summary>
public sealed class DatabaseStatusProvider : IDatabaseStatusProvider
{
    private readonly IConfiguration _configuration;
    private readonly DatabaseOptions _options;

    public DatabaseStatusProvider(
        IConfiguration configuration,
        IOptions<DatabaseOptions> options)
    {
        _configuration = configuration;
        _options = options.Value;
    }

    public DatabaseStatusDto GetStatus()
    {
        var connectionString = _configuration.GetConnectionString(_options.ConnectionStringName);
        var isConfigured = !string.IsNullOrWhiteSpace(connectionString);

        return new DatabaseStatusDto(
            Provider: _options.Provider,
            IsConfigured: isConfigured,
            Mode: isConfigured ? "Configured" : "NotConfigured");
    }
}
