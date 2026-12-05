using System.Security.Cryptography;
using LegalTerminology.Api.Services;
using Microsoft.Extensions.Configuration;

static IConfiguration Config(string? jwt, string? vault)
{
    var values = new Dictionary<string, string?>();
    if (jwt is not null) values["Jwt:SigningKey"] = jwt;
    if (vault is not null) values["AiSecurity:EncryptionKey"] = vault;
    return new ConfigurationBuilder().AddInMemoryCollection(values).Build();
}

static void Check(bool condition, string message)
{
    if (!condition) throw new Exception(message);
    Console.WriteLine("PASS: " + message);
}

static void Reject(IConfiguration config, string message)
{
    try { _ = new SecretCryptoService(config); }
    catch (InvalidOperationException) { Console.WriteLine("PASS: " + message); return; }
    throw new Exception("Expected rejection: " + message);
}

var jwt = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
var key = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));
var otherKey = Convert.ToBase64String(RandomNumberGenerator.GetBytes(32));

Reject(Config(jwt, null), "missing vault key rejected");
Reject(Config(jwt, "short"), "short vault key rejected");
Reject(Config(jwt, "REPLACE_WITH_FIXED_RANDOM_AES256_VAULT_SECRET_FOR_SQL_KEYS"), "placeholder rejected");
Reject(Config(jwt, jwt), "shared JWT and vault key rejected");

var vault = new SecretCryptoService(Config(jwt, key));
var wrongVault = new SecretCryptoService(Config(jwt, otherKey));
var freshVault = new SecretCryptoService(Config(jwt, key));
var plaintext = "sample-secret-123";
var encrypted = vault.Encrypt(plaintext);
Check(encrypted != plaintext && !encrypted.Contains(plaintext), "plaintext is not exposed");
Check(freshVault.Decrypt(encrypted) == plaintext, "round trip with same key");
Check(vault.Encrypt(plaintext) != encrypted, "random nonce per encryption");
Check(wrongVault.Decrypt(encrypted) is null, "wrong encryption key rejected");
var parts = encrypted.Split('.');
var cipher = Convert.FromBase64String(parts[2]);
cipher[0] ^= 1;
parts[2] = Convert.ToBase64String(cipher);
Check(vault.Decrypt(string.Join(".", parts)) is null, "tampered ciphertext rejected");
Check(vault.Decrypt("invalid") is null, "malformed payload rejected");
Check(vault.Decrypt(null) is null, "empty payload rejected");
Console.WriteLine("Security smoke tests passed.");
