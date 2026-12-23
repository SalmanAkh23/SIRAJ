using Microsoft.Extensions.DependencyInjection;
using Siraj.Application.Features.System.Interfaces;
using Siraj.Application.Features.System.Services;

namespace Siraj.Application;

/// <summary>
/// Registers Application layer services into the dependency injection container.
/// </summary>
public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddScoped<ISystemStatusService, SystemStatusService>();
        return services;
    }
}
