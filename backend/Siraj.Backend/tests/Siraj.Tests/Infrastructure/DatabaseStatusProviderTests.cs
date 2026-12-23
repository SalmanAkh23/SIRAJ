using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Options;
using Siraj.Infrastructure.Persistence;
using Siraj.Infrastructure.Persistence.Options;

namespace Siraj.Tests.Infrastructure;

public sealed class DatabaseStatusProviderTests
{
    [Fact]
    public void GetStatus_WhenConnectionStringIsEmpty_ReturnsNotConfigured()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = string.Empty
            })
            .Build();

        var options = Options.Create(new DatabaseOptions());
        var provider = new DatabaseStatusProvider(configuration, options);

        var status = provider.GetStatus();

        Assert.Equal("PostgreSQL", status.Provider);
        Assert.False(status.IsConfigured);
        Assert.Equal("NotConfigured", status.Mode);
    }

    [Fact]
    public void GetStatus_WhenConnectionStringIsProvided_ReturnsConfigured()
    {
        var configuration = new ConfigurationBuilder()
            .AddInMemoryCollection(new Dictionary<string, string?>
            {
                ["ConnectionStrings:DefaultConnection"] = "Host=localhost;Database=siraj_test"
            })
            .Build();

        var options = Options.Create(new DatabaseOptions());
        var provider = new DatabaseStatusProvider(configuration, options);

        var status = provider.GetStatus();

        Assert.Equal("PostgreSQL", status.Provider);
        Assert.True(status.IsConfigured);
        Assert.Equal("Configured", status.Mode);
    }
}
