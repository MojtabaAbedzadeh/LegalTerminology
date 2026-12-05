using System.Security.Cryptography;
using System.Text;

namespace LegalTerminology.Api.Services;

/// <summary>
/// AES-256-GCM symmetric vault for encrypting third-party AI API keys at rest in SQL Server.
/// </summary>
public class SecretCryptoService
{
    private readonly byte[] _key;

    public SecretCryptoService(IConfiguration config)
    {
        var seed = config["AiSecurity:EncryptionKey"];
        if (string.IsNullOrWhiteSpace(seed) || Encoding.UTF8.GetByteCount(seed) < 32 ||
            seed.Contains("REPLACE_WITH", StringComparison.OrdinalIgnoreCase) ||
            seed.Contains("change-in-prod", StringComparison.OrdinalIgnoreCase) ||
            string.Equals(seed, config["Jwt:SigningKey"], StringComparison.Ordinal))
            throw new InvalidOperationException("Configure an independent random AI encryption secret.");

        var salt = Encoding.UTF8.GetBytes("legal-ai-providers-sql-vault-v1");
        _key = Rfc2898DeriveBytes.Pbkdf2(
            Encoding.UTF8.GetBytes(seed),
            salt,
            100_000,
            HashAlgorithmName.SHA256,
            32);
    }

    public string Encrypt(string plaintext)
    {
        var nonce = RandomNumberGenerator.GetBytes(12);
        var plainBytes = Encoding.UTF8.GetBytes(plaintext);
        var cipherBytes = new byte[plainBytes.Length];
        var tag = new byte[16];

        using var aes = new AesGcm(_key, 16);
        aes.Encrypt(nonce, plainBytes, cipherBytes, tag);

        return $"{Convert.ToBase64String(nonce)}.{Convert.ToBase64String(tag)}.{Convert.ToBase64String(cipherBytes)}";
    }

    public string? Decrypt(string? payload)
    {
        if (string.IsNullOrWhiteSpace(payload)) return null;
        try
        {
            var parts = payload.Split('.');
            if (parts.Length != 3) return null;

            var nonce = Convert.FromBase64String(parts[0]);
            var tag = Convert.FromBase64String(parts[1]);
            var cipherBytes = Convert.FromBase64String(parts[2]);
            var plainBytes = new byte[cipherBytes.Length];

            using var aes = new AesGcm(_key, 16);
            aes.Decrypt(nonce, cipherBytes, tag, plainBytes);

            return Encoding.UTF8.GetString(plainBytes);
        }
        catch
        {
            return null;
        }
    }

    public static string MaskKey(string? raw)
    {
        var clean = (raw ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(clean)) return string.Empty;
        if (clean.Length <= 8) return $"{clean[..Math.Min(2, clean.Length)]}••••";
        return $"{clean[..4]}••••{clean[^4..]}";
    }
}
