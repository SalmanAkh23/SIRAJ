using Microsoft.EntityFrameworkCore;
using Siraj.Application.Common.Interfaces;
using Siraj.Domain.Common;

namespace Siraj.Infrastructure.Persistence.Repositories;

/// <summary>
/// Generic Entity Framework Core repository implementation for aggregate entities.
/// </summary>
public class EfRepository<TEntity> : IRepository<TEntity> where TEntity : BaseEntity
{
    private readonly SirajDbContext _dbContext;
    private readonly DbSet<TEntity> _dbSet;

    public EfRepository(SirajDbContext dbContext)
    {
        _dbContext = dbContext;
        _dbSet = dbContext.Set<TEntity>();
    }

    public async Task<TEntity?> GetByIdAsync(Guid id, CancellationToken cancellationToken = default)
        => await _dbSet.FirstOrDefaultAsync(entity => entity.Id == id, cancellationToken);

    public async Task<IReadOnlyList<TEntity>> ListAsync(CancellationToken cancellationToken = default)
        => await _dbSet.AsNoTracking().ToListAsync(cancellationToken);

    public async Task AddAsync(TEntity entity, CancellationToken cancellationToken = default)
        => await _dbSet.AddAsync(entity, cancellationToken);

    public void Update(TEntity entity)
        => _dbSet.Update(entity);

    public void Remove(TEntity entity)
        => _dbSet.Remove(entity);
}
