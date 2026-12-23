using System.Text;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.Mvc.RazorPages;
using Microsoft.AspNetCore.WebUtilities;
using Siraj.Infrastructure.Identity;

namespace Siraj.Api.Pages.Account;

[AllowAnonymous]
public sealed class ConfirmEmailModel : PageModel
{
    private readonly UserManager<ApplicationUser> _userManager;

    public ConfirmEmailModel(UserManager<ApplicationUser> userManager)
    {
        _userManager = userManager;
    }

    public bool Confirmed { get; private set; }
    public string StatusMessage { get; private set; } = string.Empty;

    public async Task<IActionResult> OnGetAsync(string? userId, string? code)
    {
        if (string.IsNullOrWhiteSpace(userId) || string.IsNullOrWhiteSpace(code))
        {
            StatusMessage = "Tautan konfirmasi email tidak valid.";
            return BadRequest(StatusMessage);
        }

        var user = await _userManager.FindByIdAsync(userId);
        if (user is null)
        {
            StatusMessage = "Pengguna tidak ditemukan.";
            return NotFound(StatusMessage);
        }

        string decodedCode;
        try
        {
            decodedCode = Encoding.UTF8.GetString(WebEncoders.Base64UrlDecode(code));
        }
        catch (FormatException)
        {
            StatusMessage = "Format token konfirmasi tidak valid.";
            return BadRequest(StatusMessage);
        }

        var result = await _userManager.ConfirmEmailAsync(user, decodedCode);
        Confirmed = result.Succeeded;
        StatusMessage = result.Succeeded
            ? "Email berhasil dikonfirmasi. Anda sekarang dapat masuk."
            : "Konfirmasi email gagal atau token sudah kedaluwarsa.";

        return Page();
    }
}
