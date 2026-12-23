using Siraj.Application.Common.Exceptions;
using Siraj.Application.Common.Interfaces;
using Siraj.Application.Features.System.Dtos;
using Siraj.Application.Features.System.Services;

namespace Siraj.Tests.Application;

public sealed class SystemStatusServiceTests
{
    private sealed class FakeDateTimeProvider : IDateTimeProvider
    {
        public FakeDateTimeProvider(DateTime utcNow) => UtcNow = utcNow;
        public DateTime UtcNow { get; }
    }

    private sealed class FakeDatabaseStatusProvider : IDatabaseStatusProvider
    {
        private readonly DatabaseStatusDto _status;

        public FakeDatabaseStatusProvider(DatabaseStatusDto status) => _status = status;

        public DatabaseStatusDto GetStatus() => _status;
    }

    [Fact]
    public async Task GetStatusAsync_ValidEnvironment_ReturnsExpectedSystemStatus()
    {
        var expectedTimestamp = new DateTime(2026, 12, 8, 5, 0, 0, DateTimeKind.Utc);
        var expectedDatabase = new DatabaseStatusDto("PostgreSQL", false, "NotConfigured");
        var service = new SystemStatusService(
            new FakeDateTimeProvider(expectedTimestamp),
            new FakeDatabaseStatusProvider(expectedDatabase));

        var result = await service.GetStatusAsync("  Development  ");

        Assert.Equal("SIRAJ Backend API", result.ServiceName);
        Assert.Equal("Development", result.Environment);
        Assert.Equal("1.0.0-phase1", result.Version);
        Assert.Equal(expectedTimestamp, result.TimestampUtc);
        Assert.Equal(expectedDatabase, result.Database);
    }

    [Theory]
    [InlineData("")]
    [InlineData("   ")]
    public async Task GetStatusAsync_BlankEnvironment_ThrowsApplicationValidationException(string environmentName)
    {
        var service = new SystemStatusService(
            new FakeDateTimeProvider(DateTime.UtcNow),
            new FakeDatabaseStatusProvider(new DatabaseStatusDto("PostgreSQL", false, "NotConfigured")));

        await Assert.ThrowsAsync<ApplicationValidationException>(() => service.GetStatusAsync(environmentName));
    }

    [Fact]
    public async Task GetStatusAsync_CancelledToken_ThrowsOperationCanceledException()
    {
        var service = new SystemStatusService(
            new FakeDateTimeProvider(DateTime.UtcNow),
            new FakeDatabaseStatusProvider(new DatabaseStatusDto("PostgreSQL", false, "NotConfigured")));

        using var cts = new CancellationTokenSource();
        cts.Cancel();

        await Assert.ThrowsAsync<OperationCanceledException>(() => service.GetStatusAsync("Development", cts.Token));
    }
}
