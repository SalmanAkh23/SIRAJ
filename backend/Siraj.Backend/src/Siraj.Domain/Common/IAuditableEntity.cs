namespace Siraj.Domain.Common;

/// <summary>
/// Represents an entity that tracks creation and update timestamps in UTC.
/// </summary>
public interface IAuditableEntity
{
    DateTime CreatedAtUtc { get; }
    DateTime? UpdatedAtUtc { get; }
}
