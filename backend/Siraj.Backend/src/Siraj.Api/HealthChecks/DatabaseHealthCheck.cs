using Microsoft.Extensions.Diagnostics.HealthChecks;
using Siraj.Application.Common.Interfaces;

namespace Siraj.Api.HealthChecks;

/// <summary>
/// Health check that verifies live PostgreSQL connectivity using a simple read-only query.
/// </summary>
public sealed class DatabaseHealthCheck : IHealthCheck
{
    private readonly IDatabaseConnectivityService _connectivityService;

    public DatabaseHealthCheck(IDatabaseConnectivityService connectivityService)
    {
        _connectivityService = connectivityService;
    }

    public async Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        var result = await _connectivityService.CheckConnectivityAsync(cancellationToken);

        var data = new Dictionary<string, object>
        {
            ["provider"] = result.Provider,
            ["isConfigured"] = result.IsConfigured,
            ["canConnect"] = result.CanConnect
        };

        if (!string.IsNullOrWhiteSpace(result.DatabaseName))
        {
            data["databaseName"] = result.DatabaseName;
        }

        if (result.LatencyMs.HasValue)
        {
            data["latencyMs"] = result.LatencyMs.Value;
        }

        if (!result.IsConfigured)
        {
            return HealthCheckResult.Degraded(result.Message, data: data);
        }

        return result.CanConnect
            ? HealthCheckResult.Healthy(result.Message, data)
            : HealthCheckResult.Unhealthy(result.Message, data: data);
    }
}
