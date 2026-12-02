using EduCenter.Api.Data;
using EduCenter.Api.DTOs;
using EduCenter.Api.Entities;
using EduCenter.Api.Services;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace EduCenter.Api.Controllers;

/// <summary>Manage system accounts (Admin only).</summary>
[ApiController]
[Route("api/users")]
[Authorize(Roles = Roles.Admin)]
public class UsersController(AppDbContext db, IPasswordHasher<AppUser> hasher) : ControllerBase
{
    internal static UserDto ToDto(AppUser u) =>
        new(u.Id, u.FullName, u.UserName, u.Phone, u.Role, u.IsActive, u.CreatedAt, u.LastLoginAt);

    [HttpGet]
    public async Task<IEnumerable<UserDto>> GetAll() =>
        (await db.Users.AsNoTracking().OrderBy(u => u.Role).ThenBy(u => u.FullName).ToListAsync()).Select(ToDto);

    [HttpPost]
    public async Task<ActionResult<UserDto>> Create(CreateUserRequest req)
    {
        var userName = req.UserName.Trim().ToLowerInvariant();
        if (await db.Users.AnyAsync(u => u.UserName == userName))
            throw new AppException("اسم المستخدم مستخدم بالفعل");

        var user = new AppUser { FullName = req.FullName.Trim(), UserName = userName, Phone = req.Phone, Role = req.Role };
        user.PasswordHash = hasher.HashPassword(user, req.Password);
        db.Users.Add(user);
        await db.SaveChangesAsync();
        return CreatedAtAction(nameof(GetAll), ToDto(user));
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<UserDto>> Update(int id, UpdateUserRequest req)
    {
        var user = await db.Users.FindAsync(id) ?? throw AppException.NotFound("المستخدم");
        var isSelf = id == User.GetUserId();
        if (isSelf && (!req.IsActive || req.Role != UserRole.Admin))
            throw new AppException("لا يمكنك إيقاف حسابك أو تغيير صلاحيته");

        if (user.Role == UserRole.Admin && (req.Role != UserRole.Admin || !req.IsActive))
            await EnsureAnotherActiveAdmin(id);

        user.FullName = req.FullName.Trim();
        user.Phone = req.Phone;
        user.Role = req.Role;
        user.IsActive = req.IsActive;
        await db.SaveChangesAsync();
        return ToDto(user);
    }

    [HttpPost("{id:int}/reset-password")]
    public async Task<IActionResult> ResetPassword(int id, ResetPasswordRequest req)
    {
        var user = await db.Users.FindAsync(id) ?? throw AppException.NotFound("المستخدم");
        user.PasswordHash = hasher.HashPassword(user, req.NewPassword);
        await db.SaveChangesAsync();
        return NoContent();
    }

    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id)
    {
        if (id == User.GetUserId()) throw new AppException("لا يمكنك حذف حسابك");
        var user = await db.Users.FindAsync(id) ?? throw AppException.NotFound("المستخدم");
        if (user.Role == UserRole.Admin) await EnsureAnotherActiveAdmin(id);
        db.Users.Remove(user);
        await db.SaveChangesAsync();
        return NoContent();
    }

    private async Task EnsureAnotherActiveAdmin(int exceptId)
    {
        if (!await db.Users.AnyAsync(u => u.Id != exceptId && u.Role == UserRole.Admin && u.IsActive))
            throw new AppException("يجب أن يبقى مدير نظام نشط واحد على الأقل");
    }
}
