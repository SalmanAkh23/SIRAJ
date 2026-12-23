using Siraj.Domain.Common;
using Siraj.Domain.Exceptions;

namespace Siraj.Tests.Domain;

public sealed class DomainGuardTests
{
    [Fact]
    public void AgainstNullOrWhiteSpace_TrimsAndReturnsValue()
    {
        var result = DomainGuard.AgainstNullOrWhiteSpace("  SIRAJ  ", "name");

        Assert.Equal("SIRAJ", result);
    }

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("   ")]
    public void AgainstNullOrWhiteSpace_InvalidInput_ThrowsDomainException(string? input)
    {
        var act = () => DomainGuard.AgainstNullOrWhiteSpace(input, "name");

        Assert.Throws<DomainException>(act);
    }

    [Fact]
    public void AgainstEmptyGuid_EmptyGuid_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => _ = DomainGuard.AgainstEmptyGuid(Guid.Empty, "id"));
    }

    [Fact]
    public void AgainstNegative_NegativeNumber_ThrowsDomainException()
    {
        Assert.Throws<DomainException>(() => _ = DomainGuard.AgainstNegative(-1, "score"));
    }

    [Theory]
    [InlineData(0)]
    [InlineData(10)]
    public void AgainstNegative_ZeroOrPositive_ReturnsValue(int value)
    {
        var result = DomainGuard.AgainstNegative(value, "score");

        Assert.Equal(value, result);
    }
}
