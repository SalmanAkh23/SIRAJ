using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Siraj.Application.Common.Interfaces;
using Siraj.Infrastructure.Identity;
using Siraj.Infrastructure.Persistence;
using Siraj.Infrastructure.Persistence.Options;
using Siraj.Infrastructure.Persistence.Repositories;
using Siraj.Infrastructure.Services;

namespace Siraj.Infrastructure;

/// <summary>
/// Registers Infrastructure layer services, persistence preparation, and external adapters.
/// </summary>
public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(
        this IServiceCollection services,
        IConfiguration configuration)
    {
        services.Configure<DatabaseOptions>(configuration.GetSection(DatabaseOptions.SectionName));

        services.AddSingleton<IDateTimeProvider, SystemDateTimeProvider>();
        services.AddScoped<IDatabaseStatusProvider, DatabaseStatusProvider>();
        services.AddScoped<IDatabaseConnectivityService, DatabaseConnectivityService>();

        var databaseOptions = configuration
            .GetSection(DatabaseOptions.SectionName)
            .Get<DatabaseOptions>() ?? new DatabaseOptions();

        var connectionString = configuration.GetConnectionString(databaseOptions.ConnectionStringName);

        // Register PostgreSQL DbContext only when an explicit connection string is provided.
        // In Phase 1 no live database or credentials are assumed.
        if (!string.IsNullOrWhiteSpace(connectionString))
        {
            services.AddDbContext<SirajDbContext>(options =>
            {
                options.UseNpgsql(connectionString, npgsql =>
                {
                    npgsql.CommandTimeout(databaseOptions.CommandTimeoutSeconds);
                    npgsql.MigrationsAssembly(typeof(SirajDbContext).Assembly.FullName);
                });

                options.UseOpenIddict<Guid>();

                options.EnableDetailedErrors(databaseOptions.EnableDetailedErrors);
                options.EnableSensitiveDataLogging(databaseOptions.EnableSensitiveDataLogging);
            });

            services.AddScoped(typeof(IRepository<>), typeof(EfRepository<>));
            services.AddScoped<IUnitOfWork, UnitOfWork>();
        }

        return services;
    }

    /// <summary>
    /// Registers ASP.NET Core Identity with PostgreSQL EF Core stores and SIRAJ security policies.
    /// </summary>
    public static IServiceCollection AddSirajIdentity(this IServiceCollection services)
    {
        services
            .AddIdentity<ApplicationUser, IdentityRole<Guid>>(IdentityConfiguration.Configure)
            .AddEntityFrameworkStores<SirajDbContext>()
            .AddDefaultTokenProviders();

        return services;
    }
}
