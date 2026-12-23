using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;
using Siraj.Infrastructure;
using Siraj.Infrastructure.Identity;
using Siraj.Infrastructure.Persistence;

namespace Siraj.Tests.Infrastructure;

public sealed class IdentityFoundationTests
{
    private static ServiceProvider BuildIdentityProvider()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = "Host=127.0.0.1;Port=5432;Database=siraj_test;Username=test"
            })
            .Build();

        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(configuration);
        services.AddLogging();
        services.AddInfrastructure(configuration);
        services.AddSirajIdentity();

        return services.BuildServiceProvider();
    }

    [Fact]
    public void IdentityOptions_MatchApprovedSecurityConfiguration()
    {
        using var provider = BuildIdentityProvider();
        var options = provider.GetRequiredService<IOptions<IdentityOptions>>().Value;

        Assert.True(options.User.RequireUniqueEmail);
        Assert.True(options.SignIn.RequireConfirmedEmail);

        Assert.Equal(8, options.Password.RequiredLength);
        Assert.True(options.Password.RequireDigit);
        Assert.True(options.Password.RequireLowercase);

        Assert.True(options.Lockout.AllowedForNewUsers);
        Assert.Equal(5, options.Lockout.MaxFailedAccessAttempts);
        Assert.Equal(TimeSpan.FromMinutes(10), options.Lockout.DefaultLockoutTimeSpan);
    }

    [Fact]
    public void ApplicationUser_UsesGuidPrimaryKey_AndUniqueEmailIndexInModel()
    {
        using var provider = BuildIdentityProvider();
        using var scope = provider.CreateScope();
        var dbContext = scope.ServiceProvider.GetRequiredService<SirajDbContext>();

        var userEntity = dbContext.Model.FindEntityType(typeof(ApplicationUser));
        Assert.NotNull(userEntity);

        var primaryKey = userEntity.FindPrimaryKey();
        Assert.NotNull(primaryKey);
        Assert.Single(primaryKey.Properties);
        Assert.Equal(typeof(Guid), primaryKey.Properties[0].ClrType);

        var emailProperty = userEntity.FindProperty(nameof(ApplicationUser.Email));
        var normalizedEmailProperty = userEntity.FindProperty(nameof(ApplicationUser.NormalizedEmail));
        Assert.NotNull(emailProperty);
        Assert.NotNull(normalizedEmailProperty);
        Assert.False(emailProperty.IsNullable);
        Assert.False(normalizedEmailProperty.IsNullable);

        var emailIndex = userEntity.GetIndexes()
            .SingleOrDefault(i => i.Properties.Any(p => p.Name == nameof(ApplicationUser.NormalizedEmail)));
        Assert.NotNull(emailIndex);
        Assert.True(emailIndex.IsUnique);
    }

    [Fact]
    public async Task PasswordValidator_EnforcesMinimumLengthLettersAndDigits()
    {
        using var provider = BuildIdentityProvider();
        using var scope = provider.CreateScope();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();
        var validator = scope.ServiceProvider.GetRequiredService<IPasswordValidator<ApplicationUser>>();
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "user@siraj.test", UserName = "user_siraj" };

        var tooShort = await validator.ValidateAsync(userManager, user, "Abc1234");
        Assert.False(tooShort.Succeeded);

        var missingDigit = await validator.ValidateAsync(userManager, user, "abcdefgh");
        Assert.False(missingDigit.Succeeded);

        var missingLetter = await validator.ValidateAsync(userManager, user, "12345678");
        Assert.False(missingLetter.Succeeded);

        var valid = await validator.ValidateAsync(userManager, user, "siraj2026");
        Assert.True(valid.Succeeded);
    }

    [Fact]
    public void PasswordHasher_ProducesNonPlaintextHash()
    {
        using var provider = BuildIdentityProvider();
        using var scope = provider.CreateScope();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher<ApplicationUser>>();
        var user = new ApplicationUser { Id = Guid.NewGuid(), Email = "user@siraj.test", UserName = "user_siraj" };

        const string rawPassword = "TestPassword123";
        var hash = hasher.HashPassword(user, rawPassword);

        Assert.False(string.IsNullOrWhiteSpace(hash));
        Assert.NotEqual(rawPassword, hash);
        Assert.DoesNotContain(rawPassword, hash, StringComparison.Ordinal);
        Assert.Equal(PasswordVerificationResult.Success, hasher.VerifyHashedPassword(user, hash, rawPassword));
    }
}
