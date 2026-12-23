using Microsoft.AspNetCore.Identity;

namespace Siraj.Infrastructure.Identity;

/// <summary>
/// Centralizes ASP.NET Core Identity configuration for SIRAJ.
/// </summary>
public static class IdentityConfiguration
{
    public const int MinimumPasswordLength = 8;
    public const int MaxFailedAccessAttempts = 5;
    public static readonly TimeSpan DefaultLockoutTimeSpan = TimeSpan.FromMinutes(10);

    public static void Configure(IdentityOptions options)
    {
        options.User.RequireUniqueEmail = true;

        options.SignIn.RequireConfirmedEmail = true;

        options.Password.RequiredLength = MinimumPasswordLength;
        options.Password.RequireDigit = true;
        options.Password.RequireLowercase = true;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;

        options.Lockout.AllowedForNewUsers = true;
        options.Lockout.MaxFailedAccessAttempts = MaxFailedAccessAttempts;
        options.Lockout.DefaultLockoutTimeSpan = DefaultLockoutTimeSpan;
    }
}
