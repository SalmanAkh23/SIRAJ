using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;
using Siraj.Infrastructure.Identity;

namespace Siraj.Infrastructure.Persistence;

/// <summary>
/// Entity Framework Core database context for PostgreSQL with ASP.NET Core Identity.
/// </summary>
public sealed class SirajDbContext : IdentityDbContext<ApplicationUser, IdentityRole<Guid>, Guid>
{
    public SirajDbContext(DbContextOptions<SirajDbContext> options)
        : base(options)
    {
    }

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<ApplicationUser>(entity =>
        {
            entity.Property(u => u.Email)
                .IsRequired()
                .HasMaxLength(256);

            entity.Property(u => u.NormalizedEmail)
                .IsRequired()
                .HasMaxLength(256);

            entity.HasIndex(u => u.NormalizedEmail)
                .HasDatabaseName("EmailIndex")
                .IsUnique();
        });

        modelBuilder.UseOpenIddict<Guid>();
        modelBuilder.ApplyConfigurationsFromAssembly(typeof(SirajDbContext).Assembly);
    }
}
