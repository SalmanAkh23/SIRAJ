using System.Collections.Concurrent;

namespace Siraj.Api.Services;

public sealed record EmailVerificationOutboxItem(
    Guid UserId,
    string Email,
    string ConfirmationUrl,
    DateTimeOffset CreatedAtUtc);

public interface IEmailVerificationOutbox
{
    Task EnqueueConfirmationAsync(
        Guid userId,
        string email,
        string confirmationUrl,
        CancellationToken cancellationToken = default);

    IReadOnlyList<EmailVerificationOutboxItem> GetDevelopmentMessages();
}

public sealed class DevelopmentEmailVerificationOutbox : IEmailVerificationOutbox
{
    private readonly ConcurrentQueue<EmailVerificationOutboxItem> _items = new();
    private readonly IHostEnvironment _environment;
    private readonly ILogger<DevelopmentEmailVerificationOutbox> _logger;

    public DevelopmentEmailVerificationOutbox(
        IHostEnvironment environment,
        ILogger<DevelopmentEmailVerificationOutbox> logger)
    {
        _environment = environment;
        _logger = logger;
    }

    public Task EnqueueConfirmationAsync(
        Guid userId,
        string email,
        string confirmationUrl,
        CancellationToken cancellationToken = default)
    {
        if (!_environment.IsDevelopment())
        {
            _logger.LogWarning(
                "Email verification requested in non-development environment without external SMTP adapter for user {UserId}.",
                userId);
            return Task.CompletedTask;
        }

        _items.Enqueue(new EmailVerificationOutboxItem(userId, email, confirmationUrl, DateTimeOffset.UtcNow));
        _logger.LogInformation("Development email verification queued for user {UserId}.", userId);
        return Task.CompletedTask;
    }

    public IReadOnlyList<EmailVerificationOutboxItem> GetDevelopmentMessages()
    {
        return _environment.IsDevelopment()
            ? _items.ToArray()
            : [];
    }
}
