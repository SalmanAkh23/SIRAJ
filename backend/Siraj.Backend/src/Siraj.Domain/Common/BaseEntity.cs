namespace Siraj.Domain.Common;

/// <summary>
/// Base class for all domain entities in SIRAJ.
/// </summary>
public abstract class BaseEntity : IAuditableEntity
{
    protected BaseEntity()
    {
        Id = Guid.NewGuid();
        CreatedAtUtc = DateTime.UtcNow;
    }

    protected BaseEntity(Guid id, DateTime createdAtUtc)
    {
        if (id == Guid.Empty)
        {
            throw new Exceptions.DomainException("Entity identifier cannot be empty.");
        }

        Id = id;
        CreatedAtUtc = DateTime.SpecifyKind(createdAtUtc, DateTimeKind.Utc);
    }

    public Guid Id { get; protected init; }
    public DateTime CreatedAtUtc { get; protected init; }
    public DateTime? UpdatedAtUtc { get; protected set; }

    public void MarkUpdated(DateTime utcNow)
    {
        if (utcNow < CreatedAtUtc)
        {
            throw new Exceptions.DomainException("Updated timestamp cannot be earlier than creation timestamp.");
        }

        UpdatedAtUtc = DateTime.SpecifyKind(utcNow, DateTimeKind.Utc);
    }
}
