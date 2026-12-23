using Microsoft.AspNetCore.Mvc;
using Siraj.Application.Common.Interfaces;
using Siraj.Application.Common.Models;
using Siraj.Application.Features.System.Dtos;
using Siraj.Application.Features.System.Interfaces;

namespace Siraj.Api.Controllers;

/// <summary>
/// Provides foundational system metadata endpoints for verifying API readiness.
/// </summary>
[ApiController]
[Route("api/v1/system")]
[Produces("application/json")]
public sealed class SystemController : ControllerBase
{
    private readonly ISystemStatusService _systemStatusService;
    private readonly IDatabaseConnectivityService _databaseConnectivityService;
    private readonly IDateTimeProvider _dateTimeProvider;
    private readonly IHostEnvironment _environment;

    public SystemController(
        ISystemStatusService systemStatusService,
        IDatabaseConnectivityService databaseConnectivityService,
        IDateTimeProvider dateTimeProvider,
        IHostEnvironment environment)
    {
        _systemStatusService = systemStatusService;
        _databaseConnectivityService = databaseConnectivityService;
        _dateTimeProvider = dateTimeProvider;
        _environment = environment;
    }

    /// <summary>
    /// Returns current SIRAJ backend runtime and configuration readiness metadata.
    /// </summary>
    [HttpGet("status")]
    [ProducesResponseType(typeof(ApiResponse<SystemStatusDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<ApiResponse<SystemStatusDto>>> GetStatusAsync(CancellationToken cancellationToken)
    {
        var status = await _systemStatusService.GetStatusAsync(_environment.EnvironmentName, cancellationToken);
        return Ok(ApiResponse<SystemStatusDto>.Ok(status, "SIRAJ Backend API is operational.", status.TimestampUtc));
    }

    /// <summary>
    /// Executes a lightweight read-only query against PostgreSQL to verify live database connectivity.
    /// </summary>
    [HttpGet("database-health")]
    [ProducesResponseType(typeof(ApiResponse<DatabaseHealthDto>), StatusCodes.Status200OK)]
    [ProducesResponseType(typeof(ApiResponse<DatabaseHealthDto>), StatusCodes.Status503ServiceUnavailable)]
    public async Task<ActionResult<ApiResponse<DatabaseHealthDto>>> GetDatabaseHealthAsync(CancellationToken cancellationToken)
    {
        var result = await _databaseConnectivityService.CheckConnectivityAsync(cancellationToken);
        var response = new ApiResponse<DatabaseHealthDto>(
            Success: result.CanConnect,
            Message: result.Message,
            Data: result,
            TimestampUtc: _dateTimeProvider.UtcNow);

        return result.CanConnect
            ? Ok(response)
            : StatusCode(StatusCodes.Status503ServiceUnavailable, response);
    }
}
