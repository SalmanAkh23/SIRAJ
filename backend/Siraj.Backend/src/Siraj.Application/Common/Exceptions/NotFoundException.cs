namespace Siraj.Application.Common.Exceptions;

/// <summary>
/// Represents a missing resource error at the application boundary.
/// </summary>
public sealed class NotFoundException : Exception
{
    public NotFoundException(string resourceName, object key)
        : base($"{resourceName} ({key}) was not found.")
    {
    }
}
