using Siraj.Application.Features.System.Dtos;

namespace Siraj.Application.Common.Interfaces;

/// <summary>
/// Reports the current configuration state of the persistence provider without exposing credentials.
/// </summary>
public interface IDatabaseStatusProvider
{
    DatabaseStatusDto GetStatus();
}
