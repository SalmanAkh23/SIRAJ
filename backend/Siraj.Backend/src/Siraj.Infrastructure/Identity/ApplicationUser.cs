using Microsoft.AspNetCore.Identity;

namespace Siraj.Infrastructure.Identity;

/// <summary>
/// ASP.NET Core Identity user entity for SIRAJ using a Guid primary key.
/// Email serves as the primary login identifier while UserName remains available as a profile identifier.
/// </summary>
public sealed class ApplicationUser : IdentityUser<Guid>
{
}
