using Siraj.Application.Features.System.Dtos;

namespace Siraj.Application.Features.System.Interfaces;

/// <summary>
/// Application use case for retrieving SIRAJ backend runtime metadata.
/// </summary>
public interface ISystemStatusService
{
    Task<SystemStatusDto> GetStatusAsync(string environmentName, CancellationToken cancellationToken = default);
}
