using Siraj.Application.Common.Interfaces;

namespace Siraj.Infrastructure.Services;

/// <summary>
/// Default system clock provider returning UTC time.
/// </summary>
public sealed class SystemDateTimeProvider : IDateTimeProvider
{
    public DateTime UtcNow => DateTime.UtcNow;
}
