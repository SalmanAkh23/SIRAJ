using Microsoft.Extensions.Diagnostics.HealthChecks;
using Siraj.Application.Common.Interfaces;

namespace Siraj.Api.HealthChecks;

/// <summary>
/// Reports the basic liveness and readiness metadata of the SIRAJ backend API.
/// </summary>
public sealed class ApiHealthCheck : IHealthCheck
{
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IDatabaseStatusProvider _databaseStatusProvider;

    public ApiHealthCheck(
        IDateTimeProvider dateTimeProvider,
        IDatabaseStatusProvider databaseStatusProvider)
    {
        _dateTimeProvider = dateTimeProvider;
        _databaseStatusProvider = databaseStatusProvider;
    }

    public Task<HealthCheckResult> CheckHealthAsync(
        HealthCheckContext context,
        CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        var dbStatus = _databaseStatusProvider.GetStatus();
        var data = new Dictionary<string, object>
        {
            ["service"] = "Siraj.Api",
            ["utcTimestamp"] = _dateTimeProvider.UtcNow,
            ["databaseProvider"] = dbStatus.Provider,
            ["databaseConfigured"] = dbStatus.IsConfigured
        };

        return Task.FromResult(HealthCheckResult.Healthy("SIRAJ API is running.", data));
    }
}
