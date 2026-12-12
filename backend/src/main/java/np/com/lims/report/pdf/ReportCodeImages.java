package np.com.lims.report.pdf;

import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.client.j2se.MatrixToImageWriter;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.oned.Code128Writer;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import javax.imageio.ImageIO;
import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * The verification QR and the accession barcode, drawn server-side.
 *
 * <p>On the screen report the browser draws both — {@code qrcode} into a data URI and
 * {@code jsbarcode} onto a canvas. A PDF built on the server has no browser, so they are encoded
 * here and embedded as data URIs, which keeps the finished document self-contained: a printed
 * clinical report must never need a network fetch to render its own authenticity check.
 *
 * <p>Every method returns {@code null} rather than throwing. A report that reaches a clinician
 * without its barcode is degraded; one that fails to generate at all because a code could not be
 * drawn is useless, and the caller omits the image instead.
 */
public final class ReportCodeImages {

    private static final Logger log = LoggerFactory.getLogger(ReportCodeImages.class);

    private ReportCodeImages() {
    }

    /** Verification QR as a PNG data URI, or {@code null} if it could not be drawn. */
    public static String qrDataUri(String url, int sizePx) {
        if (url == null || url.isBlank()) return null;
        try {
            BitMatrix matrix = new QRCodeWriter().encode(url, BarcodeFormat.QR_CODE, sizePx, sizePx,
                    Map.of(EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M,
                            EncodeHintType.MARGIN, 0));
            return toPngDataUri(matrix);
        } catch (WriterException | IOException e) {
            log.warn("Could not render the verification QR for {} — the report will print without it", url, e);
            return null;
        }
    }

    /**
     * Code128 barcode as a PNG data URI, or {@code null} if it could not be drawn.
     *
     * <p>Code128 covers printable ASCII, which report and accession numbers are; anything else
     * (a Devanagari suffix, say) makes ZXing throw and the caller prints the number as text alone.
     */
    public static String code128DataUri(String value, int widthPx, int heightPx) {
        if (value == null || value.isBlank()) return null;
        try {
            BitMatrix matrix = new Code128Writer().encode(value, BarcodeFormat.CODE_128, widthPx, heightPx,
                    Map.of(EncodeHintType.MARGIN, 0));
            return toPngDataUri(matrix);
        } catch (IllegalArgumentException | IOException e) {
            // Code128Writer rejects out-of-range characters with IllegalArgumentException rather
            // than the checked WriterException the QR writer throws.
            log.warn("Could not render a Code128 barcode for \"{}\" — the report will print the number as text", value, e);
            return null;
        }
    }

    private static String toPngDataUri(BitMatrix matrix) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        MatrixToImageWriter.writeToStream(matrix, "PNG", out);
        return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
    }

    private static final Map<String, String> ARROWS = new ConcurrentHashMap<>();

    private static final Color ABNORMAL_INK = new Color(0x92, 0x40, 0x0E);
    private static final Color CRITICAL_INK = new Color(0xB9, 0x1C, 0x1C);

    /**
     * The up/down marker printed against an out-of-range value, as a tiny PNG.
     *
     * <p>Drawn rather than typed. The standard PDF fonts are Latin-only, so {@code ↑} and {@code ↓}
     * render as nothing at all — silently, which is the dangerous part: the document still looks
     * finished. Embedding a Unicode face would fix it, but that means shipping a font binary with
     * every deployment for two glyphs. Lettering it {@code H}/{@code L} instead was the other
     * option and was rejected because it sits directly beside the value, where {@code 8.2 L} reads
     * as litres.
     *
     * <p>Cached: a forty-row panel asks for the same four images over and over.
     */
    public static String arrowDataUri(boolean up, boolean critical) {
        return ARROWS.computeIfAbsent((up ? "u" : "d") + (critical ? "c" : "a"),
                key -> drawArrow(up, critical));
    }

    private static String drawArrow(boolean up, boolean critical) {
        int w = 24;
        int h = 32;
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_ARGB);
        Graphics2D g = img.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setColor(critical ? CRITICAL_INK : ABNORMAL_INK);

            int midX = w / 2;
            int headHeight = 13;
            // Stem, then a solid triangular head at the pointing end.
            g.setStroke(new BasicStroke(5f, BasicStroke.CAP_BUTT, BasicStroke.JOIN_MITER));
            if (up) {
                g.drawLine(midX, h - 2, midX, headHeight - 2);
                g.fillPolygon(new int[]{midX, 1, w - 1}, new int[]{0, headHeight, headHeight}, 3);
            } else {
                g.drawLine(midX, 2, midX, h - headHeight + 2);
                g.fillPolygon(new int[]{midX, 1, w - 1}, new int[]{h, h - headHeight, h - headHeight}, 3);
            }
        } finally {
            g.dispose();
        }
        try {
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            ImageIO.write(img, "PNG", out);
            return "data:image/png;base64," + Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (IOException e) {
            // The row still carries its colour and its named flag in the Status column.
            log.warn("Could not draw the out-of-range arrow — the report will print without it", e);
            return null;
        }
    }
}
