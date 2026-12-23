namespace Siraj.Application.Features.System.Dtos;

/// <summary>
/// Represents the public system metadata and runtime status of the SIRAJ backend.
/// </summary>
public sealed record SystemStatusDto(
    string ServiceName,
    string Environment,
    string Version,
    string TargetFramework,
    DateTime TimestampUtc,
    DatabaseStatusDto Database);
