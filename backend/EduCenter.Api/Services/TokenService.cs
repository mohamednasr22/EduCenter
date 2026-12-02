using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using System.Text;
using EduCenter.Api.Entities;
using Microsoft.IdentityModel.Tokens;

namespace EduCenter.Api.Services;

public class JwtOptions
{
    public string Issuer { get; set; } = "EduCenter.Api";
    public string Audience { get; set; } = "EduCenter.Client";
    public string Key { get; set; } = string.Empty;
    public int ExpiryHours { get; set; } = 12;
}

public interface ITokenService
{
    (string Token, DateTime ExpiresAt) Create(AppUser user);
}

public class TokenService(JwtOptions options) : ITokenService
{
    public (string Token, DateTime ExpiresAt) Create(AppUser user)
    {
        var expires = DateTime.UtcNow.AddHours(options.ExpiryHours);
        var claims = new List<Claim>
        {
            new(JwtRegisteredClaimNames.Sub, user.Id.ToString()),
            new(ClaimTypes.NameIdentifier, user.Id.ToString()),
            new(ClaimTypes.Name, user.UserName),
            new("fullName", user.FullName),
            new(ClaimTypes.Role, user.Role.ToString())
        };

        var key = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(options.Key));
        var token = new JwtSecurityToken(
            issuer: options.Issuer,
            audience: options.Audience,
            claims: claims,
            expires: expires,
            signingCredentials: new SigningCredentials(key, SecurityAlgorithms.HmacSha256));

        return (new JwtSecurityTokenHandler().WriteToken(token), expires);
    }
}
