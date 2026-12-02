using System.Security.Claims;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Services;

/// <summary>Business error that is returned to the client as a readable message.</summary>
public class AppException(string message, int statusCode = StatusCodes.Status400BadRequest) : Exception(message)
{
    public int StatusCode { get; } = statusCode;

    public static AppException NotFound(string what) => new($"{what} غير موجود", StatusCodes.Status404NotFound);
}

public class GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger) : IExceptionHandler
{
    public async ValueTask<bool> TryHandleAsync(HttpContext ctx, Exception ex, CancellationToken ct)
    {
        var (status, message) = ex switch
        {
            AppException app => (app.StatusCode, app.Message),
            DbUpdateException => (StatusCodes.Status409Conflict,
                "تعذر حفظ البيانات: يوجد سجل مكرر أو مرتبط ببيانات أخرى"),
            _ => (StatusCodes.Status500InternalServerError, "حدث خطأ غير متوقع، حاول مرة أخرى")
        };

        if (status >= 500) logger.LogError(ex, "Unhandled error");
        else logger.LogWarning("{Status}: {Message}", status, ex.Message);

        ctx.Response.StatusCode = status;
        await ctx.Response.WriteAsJsonAsync(new ProblemDetails
        {
            Status = status,
            Title = message,
            Detail = message
        }, ct);
        return true;
    }
}

public static class ClaimsExtensions
{
    public static int? GetUserId(this ClaimsPrincipal user) =>
        int.TryParse(user.FindFirstValue(ClaimTypes.NameIdentifier), out var id) ? id : null;

    public static bool IsAdmin(this ClaimsPrincipal user) => user.IsInRole(Roles.Admin);
}

public static class Roles
{
    public const string Admin = "Admin";
    public const string Employee = "Employee";
    public const string Any = "Admin,Employee";
}
