package np.com.lims.dermatology;

import np.com.lims.common.exception.ApiException;
import np.com.lims.dermatology.storage.DermPhotoStorageProperties;
import np.com.lims.dermatology.storage.DermPhotoStorageService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;

import static org.junit.jupiter.api.Assertions.*;

class DermPhotoStorageServiceTest {

    @Test
    void databaseProvider_keepsBytesInDbColumn() {
        DermPhotoStorageProperties props = new DermPhotoStorageProperties();
        props.setProvider("DATABASE");
        DermPhotoStorageService storage = new DermPhotoStorageService(props);

        byte[] payload = "jpeg-bytes".getBytes(StandardCharsets.UTF_8);
        DermPhotoStorageService.StoredObject stored = storage.store(5L, 10L, "before.jpg", "image/jpeg", payload);

        assertEquals(DermPhotoStorageService.PROVIDER_DATABASE, stored.provider());
        assertNull(stored.storageKey());
        assertArrayEquals(payload, stored.dbBytes());
        assertArrayEquals(payload, storage.load(stored.provider(), stored.storageKey(), stored.dbBytes()));
    }

    @Test
    void localDiskProvider_storesLoadsAndDeletesSafely(@TempDir Path tempDir) throws Exception {
        DermPhotoStorageProperties props = new DermPhotoStorageProperties();
        props.setProvider("LOCAL_DISK");
        props.setLocalDir(tempDir.toString());
        DermPhotoStorageService storage = new DermPhotoStorageService(props);

        byte[] payload = "compressed-after-photo".getBytes(StandardCharsets.UTF_8);
        DermPhotoStorageService.StoredObject stored = storage.store(5L, 22L, "after.webp", "image/webp", payload);

        assertEquals(DermPhotoStorageService.PROVIDER_LOCAL_DISK, stored.provider());
        assertNotNull(stored.storageKey());
        assertTrue(stored.storageKey().startsWith("org-5/patient-22/"));
        assertTrue(stored.storageKey().endsWith(".webp"));
        assertNull(stored.dbBytes());

        Path expectedFile = tempDir.resolve(stored.storageKey());
        assertTrue(Files.exists(expectedFile));
        assertArrayEquals(payload, storage.load(stored.provider(), stored.storageKey(), null));

        storage.delete(stored.provider(), stored.storageKey());
        assertFalse(Files.exists(expectedFile));

        assertThrows(ApiException.class, () -> storage.load("LOCAL_DISK", "../escape.jpg", null));
    }

    @Test
    void s3Provider_validatesConfigurationAndBuildsEndpointUri() {
        DermPhotoStorageProperties props = new DermPhotoStorageProperties();
        props.setProvider("S3");
        DermPhotoStorageService storage = new DermPhotoStorageService(props);

        assertThrows(ApiException.class,
                () -> storage.store(5L, 10L, "face.jpg", "image/jpeg", new byte[]{1, 2, 3}));

        props.setS3Endpoint("https://account123.r2.cloudflarestorage.com/");
        props.setS3Bucket("derm-photos");
        props.setS3Region("auto");
        props.setS3AccessKey("AKIAEXAMPLE");
        props.setS3SecretKey("secret-example-key");
        java.net.URI uri = storage.s3Uri("org-5/patient-10/test.jpg");
        assertEquals("https://account123.r2.cloudflarestorage.com/derm-photos/org-5/patient-10/test.jpg", uri.toString());

        String auth = storage.signV4("PUT", uri, "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
                java.time.Instant.parse("2026-12-03T10:00:00Z"));
        assertTrue(auth.startsWith("AWS4-HMAC-SHA256 Credential=AKIAEXAMPLE/20261203/auto/s3/aws4_request"));
        assertTrue(auth.contains("SignedHeaders=host;x-amz-content-sha256;x-amz-date"));
        assertTrue(auth.contains("Signature="));
    }
}
