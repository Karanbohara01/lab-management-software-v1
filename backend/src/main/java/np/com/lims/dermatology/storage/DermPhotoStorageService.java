package np.com.lims.dermatology.storage;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.io.IOException;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.HexFormat;
import java.util.UUID;

/**
 * Pluggable storage backend for Dermatology clinical photos.
 * Supports {@code DATABASE} (legacy/default LONGBLOB), {@code LOCAL_DISK} (clinic NAS/volume),
 * and {@code S3} (AWS S3 / Cloudflare R2 / MinIO via pure-Java AWS SigV4).
 */
@Service
public class DermPhotoStorageService {

    public static final String PROVIDER_DATABASE = "DATABASE";
    public static final String PROVIDER_LOCAL_DISK = "LOCAL_DISK";
    public static final String PROVIDER_S3 = "S3";

    private static final DateTimeFormatter AMZ_DATE_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);
    private static final DateTimeFormatter DATE_STAMP_FMT =
            DateTimeFormatter.ofPattern("yyyyMMdd").withZone(ZoneOffset.UTC);

    public record StoredObject(String provider, String storageKey, byte[] dbBytes) {}

    private final DermPhotoStorageProperties props;
    private volatile HttpClient httpClient;

    public DermPhotoStorageService(DermPhotoStorageProperties props) {
        this.props = props;
    }

    private HttpClient httpClient() {
        HttpClient client = this.httpClient;
        if (client == null) {
            synchronized (this) {
                client = this.httpClient;
                if (client == null) {
                    client = HttpClient.newBuilder()
                            .connectTimeout(Duration.ofSeconds(10))
                            .build();
                    this.httpClient = client;
                }
            }
        }
        return client;
    }

    public StoredObject store(Long orgId, Long patientId, String originalFileName, String contentType, byte[] bytes) {
        String provider = normalizedProvider(props.getProvider());
        if (PROVIDER_DATABASE.equals(provider)) {
            return new StoredObject(PROVIDER_DATABASE, null, bytes);
        }
        String key = buildStorageKey(orgId, patientId, originalFileName);
        if (PROVIDER_LOCAL_DISK.equals(provider)) {
            Path target = resolveSafeLocalPath(key);
            try {
                Files.createDirectories(target.getParent());
                Files.write(target, bytes);
            } catch (IOException e) {
                throw new ApiException(ErrorCode.INTERNAL_ERROR, "Failed to write clinical photo to local storage");
            }
            return new StoredObject(PROVIDER_LOCAL_DISK, key, null);
        }
        if (PROVIDER_S3.equals(provider)) {
            s3Put(key, contentType, bytes);
            return new StoredObject(PROVIDER_S3, key, null);
        }
        throw new ApiException(ErrorCode.VALIDATION_FAILED, "Unsupported photo storage provider: " + provider);
    }

    public byte[] load(String provider, String storageKey, byte[] dbBytes) {
        String p = normalizedProvider(provider);
        if (PROVIDER_DATABASE.equals(p)) {
            if (dbBytes == null) {
                throw new ApiException(ErrorCode.INTERNAL_ERROR, "Photo binary missing in database");
            }
            return dbBytes;
        }
        if (storageKey == null || storageKey.isBlank()) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "External storage key is missing");
        }
        if (PROVIDER_LOCAL_DISK.equals(p)) {
            Path target = resolveSafeLocalPath(storageKey);
            try {
                return Files.readAllBytes(target);
            } catch (IOException e) {
                throw new ApiException(ErrorCode.INTERNAL_ERROR, "Failed to read clinical photo from disk storage");
            }
        }
        if (PROVIDER_S3.equals(p)) {
            return s3Get(storageKey);
        }
        throw new ApiException(ErrorCode.INTERNAL_ERROR, "Unknown photo storage provider: " + p);
    }

    public void delete(String provider, String storageKey) {
        String p = normalizedProvider(provider);
        if (PROVIDER_DATABASE.equals(p) || storageKey == null || storageKey.isBlank()) {
            return;
        }
        if (PROVIDER_LOCAL_DISK.equals(p)) {
            Path target = resolveSafeLocalPath(storageKey);
            try {
                Files.deleteIfExists(target);
            } catch (IOException ignored) {
                // Best-effort cleanup
            }
            return;
        }
        if (PROVIDER_S3.equals(p)) {
            s3Delete(storageKey);
        }
    }

    Path resolveSafeLocalPath(String storageKey) {
        if (storageKey == null || storageKey.isBlank() || storageKey.contains("..")) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Invalid photo storage key");
        }
        Path base = Path.of(props.getLocalDir()).toAbsolutePath().normalize();
        Path resolved = base.resolve(storageKey).normalize();
        if (!resolved.startsWith(base)) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Photo path escapes configured local directory");
        }
        return resolved;
    }

    static String buildStorageKey(Long orgId, Long patientId, String originalFileName) {
        String ext = "jpg";
        if (originalFileName != null) {
            int dot = originalFileName.lastIndexOf('.');
            if (dot >= 0 && dot < originalFileName.length() - 1) {
                String candidate = originalFileName.substring(dot + 1).replaceAll("[^a-zA-Z0-9]", "").toLowerCase();
                if (!candidate.isEmpty() && candidate.length() <= 6) {
                    ext = candidate;
                }
            }
        }
        return "org-" + (orgId != null ? orgId : 0)
                + "/patient-" + (patientId != null ? patientId : 0)
                + "/" + LocalDate.now(ZoneOffset.UTC)
                + "/" + UUID.randomUUID() + "." + ext;
    }

    private static String normalizedProvider(String raw) {
        return raw == null || raw.isBlank() ? PROVIDER_DATABASE : raw.trim().toUpperCase();
    }

    // ================= S3 / CLOUDFLARE R2 SIGV4 =================

    private void s3Put(String key, String contentType, byte[] bytes) {
        URI uri = s3Uri(key);
        String payloadHash = sha256Hex(bytes);
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String auth = signV4("PUT", uri, payloadHash, now);

        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(30))
                .header("Content-Type", contentType != null ? contentType : "application/octet-stream")
                .header("x-amz-date", amzDate)
                .header("x-amz-content-sha256", payloadHash)
                .header("Authorization", auth)
                .PUT(HttpRequest.BodyPublishers.ofByteArray(bytes))
                .build();
        try {
            HttpResponse<byte[]> res = httpClient().send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() < 200 || res.statusCode() >= 300) {
                throw new ApiException(ErrorCode.INTERNAL_ERROR,
                        "S3 photo upload failed with HTTP " + res.statusCode());
            }
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "S3 photo upload failed: " + e.getMessage());
        }
    }

    private byte[] s3Get(String key) {
        URI uri = s3Uri(key);
        String payloadHash = sha256Hex(new byte[0]);
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String auth = signV4("GET", uri, payloadHash, now);

        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(30))
                .header("x-amz-date", amzDate)
                .header("x-amz-content-sha256", payloadHash)
                .header("Authorization", auth)
                .GET()
                .build();
        try {
            HttpResponse<byte[]> res = httpClient().send(req, HttpResponse.BodyHandlers.ofByteArray());
            if (res.statusCode() < 200 || res.statusCode() >= 300) {
                throw new ApiException(ErrorCode.INTERNAL_ERROR,
                        "S3 photo download failed with HTTP " + res.statusCode());
            }
            return res.body();
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "S3 photo download failed: " + e.getMessage());
        }
    }

    private void s3Delete(String key) {
        URI uri = s3Uri(key);
        String payloadHash = sha256Hex(new byte[0]);
        Instant now = Instant.now();
        String amzDate = AMZ_DATE_FMT.format(now);
        String auth = signV4("DELETE", uri, payloadHash, now);

        HttpRequest req = HttpRequest.newBuilder(uri)
                .timeout(Duration.ofSeconds(20))
                .header("x-amz-date", amzDate)
                .header("x-amz-content-sha256", payloadHash)
                .header("Authorization", auth)
                .DELETE()
                .build();
        try {
            httpClient().send(req, HttpResponse.BodyHandlers.discarding());
        } catch (IOException | InterruptedException e) {
            if (e instanceof InterruptedException) Thread.currentThread().interrupt();
        }
    }

    public URI s3Uri(String key) {
        if (props.getS3Endpoint() == null || props.getS3Endpoint().isBlank()
                || props.getS3Bucket() == null || props.getS3Bucket().isBlank()
                || props.getS3AccessKey() == null || props.getS3AccessKey().isBlank()
                || props.getS3SecretKey() == null || props.getS3SecretKey().isBlank()) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED,
                    "S3 photo storage credentials (endpoint, bucket, access-key, secret-key) are not configured");
        }
        String endpoint = props.getS3Endpoint().trim().replaceAll("/+$", "");
        String bucket = props.getS3Bucket().trim().replaceAll("^/+|/+$", "");
        String cleanKey = key.replaceAll("^/+", "");
        return URI.create(endpoint + "/" + bucket + "/" + cleanKey);
    }

    public String signV4(String method, URI uri, String payloadHash, Instant timestamp) {
        String amzDate = AMZ_DATE_FMT.format(timestamp);
        String dateStamp = DATE_STAMP_FMT.format(timestamp);
        String region = (props.getS3Region() == null || props.getS3Region().isBlank()) ? "auto" : props.getS3Region().trim();
        String host = uri.getRawAuthority();
        String canonicalUri = uri.getRawPath();
        String signedHeaders = "host;x-amz-content-sha256;x-amz-date";

        String canonicalRequest = method + "\n"
                + canonicalUri + "\n"
                + "\n"
                + "host:" + host + "\n"
                + "x-amz-content-sha256:" + payloadHash + "\n"
                + "x-amz-date:" + amzDate + "\n"
                + "\n"
                + signedHeaders + "\n"
                + payloadHash;

        String scope = dateStamp + "/" + region + "/s3/aws4_request";
        String stringToSign = "AWS4-HMAC-SHA256\n"
                + amzDate + "\n"
                + scope + "\n"
                + sha256Hex(canonicalRequest.getBytes(StandardCharsets.UTF_8));

        byte[] kDate = hmacSha256(("AWS4" + props.getS3SecretKey()).getBytes(StandardCharsets.UTF_8), dateStamp);
        byte[] kRegion = hmacSha256(kDate, region);
        byte[] kService = hmacSha256(kRegion, "s3");
        byte[] kSigning = hmacSha256(kService, "aws4_request");
        String signature = HexFormat.of().formatHex(hmacSha256(kSigning, stringToSign));

        return "AWS4-HMAC-SHA256 Credential=" + props.getS3AccessKey() + "/" + scope
                + ", SignedHeaders=" + signedHeaders
                + ", Signature=" + signature;
    }

    static String sha256Hex(byte[] data) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(md.digest(data));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 unavailable", e);
        }
    }

    private static byte[] hmacSha256(byte[] key, String data) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(key, "HmacSHA256"));
            return mac.doFinal(data.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }
}
