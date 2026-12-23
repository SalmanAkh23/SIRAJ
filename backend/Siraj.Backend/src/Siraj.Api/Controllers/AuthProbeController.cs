using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using OpenIddict.Abstractions;
using OpenIddict.Validation.AspNetCore;
using Siraj.Application.Common.Interfaces;
using Siraj.Application.Common.Models;
using static OpenIddict.Abstractions.OpenIddictConstants;

namespace Siraj.Api.Controllers;

[ApiController]
[Route("api/v1/auth")]
[Produces("application/json")]
[Authorize(AuthenticationSchemes = OpenIddictValidationAspNetCoreDefaults.AuthenticationScheme)]
public sealed class AuthProbeController : ControllerBase
{
    private readonly IDateTimeProvider _dateTimeProvider;

    public AuthProbeController(IDateTimeProvider dateTimeProvider)
    {
        _dateTimeProvider = dateTimeProvider;
    }

    [HttpGet("me")]
    public ActionResult<ApiResponse<object>> GetCurrentUser()
    {
        var payload = new
        {
            Subject = User.GetClaim(Claims.Subject),
            Email = User.GetClaim(Claims.Email),
            Username = User.GetClaim(Claims.PreferredUsername)
        };

        return Ok(ApiResponse<object>.Ok(payload, "Authenticated via OpenIddict Bearer token.", _dateTimeProvider.UtcNow));
    }
}
