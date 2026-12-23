using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Siraj.Application.Common.Interfaces;
using Siraj.Infrastructure;

namespace Siraj.Tests.Infrastructure;

public sealed class DatabaseConnectivityServiceTests
{
    [Fact]
    public async Task CheckConnectivityAsync_WhenNotConfigured_ReturnsNotConfigured()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = string.Empty
            })
            .Build();

        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(configuration);
        services.AddLogging();
        services.AddInfrastructure(configuration);
        await using var provider = services.BuildServiceProvider();

        using var scope = provider.CreateScope();
        var connectivityService = scope.ServiceProvider.GetRequiredService<IDatabaseConnectivityService>();

        var result = await connectivityService.CheckConnectivityAsync();

        Assert.Equal("PostgreSQL", result.Provider);
        Assert.False(result.IsConfigured);
        Assert.False(result.CanConnect);
        Assert.Equal("NotConfigured", result.Status);
        Assert.Null(result.DatabaseName);
    }

    [Fact]
    public async Task CheckConnectivityAsync_WhenConnectionFails_DoesNotLeakPasswordOrConnectionString()
    {
        const string secretPassword = "DO_NOT_LEAK_THIS_SECRET";
        const string fakeConnectionString = $"Host=127.0.0.1;Port=59999;Database=siraj_unreachable;Username=test_user;Password={secretPassword};Timeout=1";

        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = fakeConnectionString
            })
            .Build();

        var services = new ServiceCollection();
        services.AddSingleton<IConfiguration>(configuration);
        services.AddLogging();
        services.AddInfrastructure(configuration);
        await using var provider = services.BuildServiceProvider();

        using var scope = provider.CreateScope();
        var connectivityService = scope.ServiceProvider.GetRequiredService<IDatabaseConnectivityService>();

        var result = await connectivityService.CheckConnectivityAsync();

        Assert.Equal("PostgreSQL", result.Provider);
        Assert.True(result.IsConfigured);
        Assert.False(result.CanConnect);
        Assert.Equal("Unhealthy", result.Status);
        Assert.Null(result.DatabaseName);
        Assert.DoesNotContain(secretPassword, result.Message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Host=", result.Message, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain("Password", result.Message, StringComparison.OrdinalIgnoreCase);
    }
}
