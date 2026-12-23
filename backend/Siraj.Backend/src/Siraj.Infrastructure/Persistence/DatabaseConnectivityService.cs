using System.Data;
using System.Diagnostics;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using Siraj.Application.Common.Interfaces;
using Siraj.Application.Features.System.Dtos;
using Siraj.Infrastructure.Persistence.Options;

namespace Siraj.Infrastructure.Persistence;

/// <summary>
/// Verifies PostgreSQL connectivity using a simple read-only query while sanitizing all errors.
/// </summary>
public sealed class DatabaseConnectivityService : IDatabaseConnectivityService
{
    private readonly IServiceProvider _serviceProvider;
    private readonly IDatabaseStatusProvider _databaseStatusProvider;
    private readonly DatabaseOptions _options;
    private readonly ILogger<DatabaseConnectivityService> _logger;

    public DatabaseConnectivityService(
        IServiceProvider serviceProvider,
        IDatabaseStatusProvider databaseStatusProvider,
        IOptions<DatabaseOptions> options,
        ILogger<DatabaseConnectivityService> logger)
    {
        _serviceProvider = serviceProvider;
        _databaseStatusProvider = databaseStatusProvider;
        _options = options.Value;
        _logger = logger;
    }

    public async Task<DatabaseHealthDto> CheckConnectivityAsync(CancellationToken cancellationToken = default)
    {
        var status = _databaseStatusProvider.GetStatus();
        var dbContext = _serviceProvider.GetService<SirajDbContext>();

        if (!status.IsConfigured || dbContext is null)
        {
            return new DatabaseHealthDto(
                Provider: _options.Provider,
                IsConfigured: false,
                CanConnect: false,
                Status: "NotConfigured",
                DatabaseName: null,
                LatencyMs: null,
                Message: "Database connection string is not configured.");
        }

        var stopwatch = Stopwatch.StartNew();
        var openedHere = false;

        try
        {
            var connection = dbContext.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open)
            {
                await dbContext.Database.OpenConnectionAsync(cancellationToken);
                openedHere = true;
            }

            await using var command = connection.CreateCommand();
            command.CommandText = "SELECT 1, current_database();";
            command.CommandTimeout = _options.CommandTimeoutSeconds;

            await using var reader = await command.ExecuteReaderAsync(cancellationToken);
            string? databaseName = null;
            var querySucceeded = false;

            if (await reader.ReadAsync(cancellationToken))
            {
                querySucceeded = reader.GetInt32(0) == 1;
                databaseName = reader.IsDBNull(1) ? null : reader.GetString(1);
            }

            stopwatch.Stop();

            if (!querySucceeded)
            {
                return new DatabaseHealthDto(
                    Provider: _options.Provider,
                    IsConfigured: true,
                    CanConnect: false,
                    Status: "Unhealthy",
                    DatabaseName: null,
                    LatencyMs: Math.Round(stopwatch.Elapsed.TotalMilliseconds, 2),
                    Message: "Database query verification did not return expected result.");
            }

            return new DatabaseHealthDto(
                Provider: _options.Provider,
                IsConfigured: true,
                CanConnect: true,
                Status: "Healthy",
                DatabaseName: databaseName,
                LatencyMs: Math.Round(stopwatch.Elapsed.TotalMilliseconds, 2),
                Message: "PostgreSQL connection and query succeeded.");
        }
        catch (OperationCanceledException)
        {
            throw;
        }
        catch (Exception ex)
        {
            stopwatch.Stop();
            _logger.LogError("PostgreSQL connectivity check failed with {ExceptionType}.", ex.GetType().Name);

            return new DatabaseHealthDto(
                Provider: _options.Provider,
                IsConfigured: true,
                CanConnect: false,
                Status: "Unhealthy",
                DatabaseName: null,
                LatencyMs: null,
                Message: "Unable to connect to PostgreSQL database.");
        }
        finally
        {
            if (openedHere)
            {
                await dbContext.Database.CloseConnectionAsync();
            }
        }
    }
}
