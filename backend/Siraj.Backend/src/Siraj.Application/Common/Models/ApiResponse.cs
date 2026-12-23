namespace Siraj.Application.Common.Models;

/// <summary>
/// Standard response envelope returned by SIRAJ REST API endpoints.
/// </summary>
public sealed record ApiResponse<T>(
    bool Success,
    string Message,
    T? Data,
    DateTime TimestampUtc)
{
    public static ApiResponse<T> Ok(T data, string message = "Request completed successfully.", DateTime? timestampUtc = null)
        => new(true, message, data, timestampUtc ?? DateTime.UtcNow);
}
