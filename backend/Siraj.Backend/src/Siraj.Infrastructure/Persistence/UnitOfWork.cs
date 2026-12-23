using Siraj.Application.Common.Interfaces;

namespace Siraj.Infrastructure.Persistence;

/// <summary>
/// Coordinates persistence commits through <see cref="SirajDbContext"/>.
/// </summary>
public sealed class UnitOfWork : IUnitOfWork
{
    private readonly SirajDbContext _dbContext;

    public UnitOfWork(SirajDbContext dbContext)
    {
        _dbContext = dbContext;
    }

    public Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
        => _dbContext.SaveChangesAsync(cancellationToken);
}
