namespace Siraj.Application.Features.System.Dtos;

/// <summary>
/// Represents the live connectivity check result against PostgreSQL without exposing secrets.
/// </summary>
public sealed record DatabaseHealthDto(
    string Provider,
    bool IsConfigured,
    bool CanConnect,
    string Status,
    string? DatabaseName,
    double? LatencyMs,
    string Message);
