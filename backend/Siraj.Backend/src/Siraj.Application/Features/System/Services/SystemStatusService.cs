using System.Runtime.InteropServices;
using Siraj.Application.Common.Exceptions;
using Siraj.Application.Common.Interfaces;
using Siraj.Application.Features.System.Dtos;
using Siraj.Application.Features.System.Interfaces;

namespace Siraj.Application.Features.System.Services;

/// <summary>
/// Provides application-level runtime status information.
/// </summary>
public sealed class SystemStatusService : ISystemStatusService
{
    private const string ServiceTitle = "SIRAJ Backend API";
    private const string ServiceVersion = "1.0.0-phase1";

    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IDatabaseStatusProvider _databaseStatusProvider;

    public SystemStatusService(
        IDateTimeProvider dateTimeProvider,
        IDatabaseStatusProvider databaseStatusProvider)
    {
        _dateTimeProvider = dateTimeProvider;
        _databaseStatusProvider = databaseStatusProvider;
    }

    public Task<SystemStatusDto> GetStatusAsync(string environmentName, CancellationToken cancellationToken = default)
    {
        cancellationToken.ThrowIfCancellationRequested();

        if (string.IsNullOrWhiteSpace(environmentName))
        {
            throw new ApplicationValidationException(new Dictionary<string, string[]>
            {
                [nameof(environmentName)] = ["Environment name is required."]
            });
        }

        var status = new SystemStatusDto(
            ServiceName: ServiceTitle,
            Environment: environmentName.Trim(),
            Version: ServiceVersion,
            TargetFramework: RuntimeInformation.FrameworkDescription,
            TimestampUtc: _dateTimeProvider.UtcNow,
            Database: _databaseStatusProvider.GetStatus());

        return Task.FromResult(status);
    }
}
