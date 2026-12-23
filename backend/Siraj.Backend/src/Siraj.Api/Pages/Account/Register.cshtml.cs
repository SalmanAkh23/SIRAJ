using System.ComponentModel.DataAnnotations;
using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Microsoft.AspNetCore.WebUtilities;
using Siraj.Api.Services;
using Siraj.Infrastructure.Identity;

namespace Siraj.Api.Pages.Account;

[AllowAnonymous]
public sealed class RegisterModel : PageModel
{
    private readonly UserManager<ApplicationUser> _userManager;
    private readonly IEmailVerificationOutbox _emailOutbox;

    public RegisterModel(
        UserManager<ApplicationUser> userManager,
        IEmailVerificationOutbox emailOutbox)
    {
        _userManager = userManager;
        _emailOutbox = emailOutbox;
    }

    [BindProperty]
    public InputModel Input { get; set; } = new();

    public string? ReturnUrl { get; set; }
    public bool RegistrationCompleted { get; private set; }

    public sealed class InputModel
    {
        [Required]
        [EmailAddress]
        public string Email { get; set; } = string.Empty;

        [StringLength(50, MinimumLength = 3)]
        public string? Username { get; set; }

        [Required]
        [MinLength(8)]
        [DataType(DataType.Password)]
        public string Password { get; set; } = string.Empty;
    }

    public void OnGet(string? returnUrl = null)
    {
        ReturnUrl = ResolveSafeReturnUrl(returnUrl);
    }

    public async Task<IActionResult> OnPostAsync(string? returnUrl = null, CancellationToken cancellationToken = default)
    {
        ReturnUrl = ResolveSafeReturnUrl(returnUrl);

        if (!ModelState.IsValid)
        {
            return Page();
        }

        var email = Input.Email.Trim();
        var userName = string.IsNullOrWhiteSpace(Input.Username)
            ? BuildDefaultUsername(email)
            : Input.Username.Trim();

        var user = new ApplicationUser
        {
            Id = Guid.CreateVersion7(),
            UserName = userName,
            Email = email
        };

        var createResult = await _userManager.CreateAsync(user, Input.Password);
        if (!createResult.Succeeded)
        {
            foreach (var error in createResult.Errors)
            {
                ModelState.AddModelError(string.Empty, error.Description);
            }
            return Page();
        }

        var token = await _userManager.GenerateEmailConfirmationTokenAsync(user);
        var encodedToken = WebEncoders.Base64UrlEncode(Encoding.UTF8.GetBytes(token));

        var confirmationUrl = Url.Page(
            "/Account/ConfirmEmail",
            pageHandler: null,
            values: new { userId = user.Id, code = encodedToken },
            protocol: Request.Scheme) ?? $"/Account/ConfirmEmail?userId={user.Id}&code={encodedToken}";

        await _emailOutbox.EnqueueConfirmationAsync(user.Id, email, confirmationUrl, cancellationToken);

        RegistrationCompleted = true;
        return Page();
    }

    private string ResolveSafeReturnUrl(string? returnUrl)
    {
        if (!string.IsNullOrWhiteSpace(returnUrl) && Url.IsLocalUrl(returnUrl))
        {
            return returnUrl;
        }

        return Url.Content("~/");
    }

    private static string BuildDefaultUsername(string email)
    {
        var prefix = email.Split('@')[0];
        var sanitized = new string(prefix.Where(ch => char.IsLetterOrDigit(ch) || ch == '_').ToArray());
        var baseName = string.IsNullOrWhiteSpace(sanitized) ? "siraj_user" : sanitized;
        var suffix = Guid.NewGuid().ToString("N")[..6];
        return $"{baseName}_{suffix}";
    }
}
