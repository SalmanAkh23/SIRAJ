using Siraj.Domain.Common;
using Siraj.Domain.Exceptions;

namespace Siraj.Tests.Domain;

public sealed class BaseEntityTests
{
    private sealed class TestEntity : BaseEntity
    {
        public TestEntity()
        {
        }

        public TestEntity(Guid id, DateTime createdAtUtc)
            : base(id, createdAtUtc)
        {
        }
    }

    [Fact]
    public void Constructor_SetsNonEmptyIdAndUtcCreationTimestamp()
    {
        var entity = new TestEntity();

        Assert.NotEqual(Guid.Empty, entity.Id);
        Assert.Equal(DateTimeKind.Utc, entity.CreatedAtUtc.Kind);
        Assert.Null(entity.UpdatedAtUtc);
    }

    [Fact]
    public void ParameterizedConstructor_WithEmptyGuid_ThrowsDomainException()
    {
        var act = () => new TestEntity(Guid.Empty, DateTime.UtcNow);

        Assert.Throws<DomainException>(act);
    }

    [Fact]
    public void MarkUpdated_WithValidTimestamp_SetsUpdatedAtUtc()
    {
        var createdAt = new DateTime(2026, 12, 8, 4, 0, 0, DateTimeKind.Utc);
        var updatedAt = createdAt.AddMinutes(5);
        var entity = new TestEntity(Guid.NewGuid(), createdAt);

        entity.MarkUpdated(updatedAt);

        Assert.Equal(updatedAt, entity.UpdatedAtUtc);
        Assert.Equal(DateTimeKind.Utc, entity.UpdatedAtUtc?.Kind);
    }

    [Fact]
    public void MarkUpdated_EarlierThanCreation_ThrowsDomainException()
    {
        var createdAt = new DateTime(2026, 12, 8, 4, 0, 0, DateTimeKind.Utc);
        var entity = new TestEntity(Guid.NewGuid(), createdAt);

        var act = () => entity.MarkUpdated(createdAt.AddSeconds(-1));

        Assert.Throws<DomainException>(act);
    }
}
