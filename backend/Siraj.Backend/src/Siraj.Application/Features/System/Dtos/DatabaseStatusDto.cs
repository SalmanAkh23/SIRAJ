namespace Siraj.Application.Features.System.Dtos;

/// <summary>
/// Describes the current persistence readiness without exposing connection details.
/// </summary>
public sealed record DatabaseStatusDto(
    string Provider,
    bool IsConfigured,
    string Mode);
