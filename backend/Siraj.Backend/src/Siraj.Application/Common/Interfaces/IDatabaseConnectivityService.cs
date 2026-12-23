using Siraj.Application.Features.System.Dtos;

namespace Siraj.Application.Common.Interfaces;

/// <summary>
/// Executes a lightweight, safe connectivity check against the configured database.
/// </summary>
public interface IDatabaseConnectivityService
{
    Task<DatabaseHealthDto> CheckConnectivityAsync(CancellationToken cancellationToken = default);
}
