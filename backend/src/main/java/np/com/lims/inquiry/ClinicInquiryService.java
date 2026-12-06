package np.com.lims.inquiry;

import np.com.lims.common.exception.ApiException;
import np.com.lims.common.exception.ErrorCode;
import np.com.lims.common.sequence.SequenceService;
import np.com.lims.common.tenant.TenantContext;
import np.com.lims.common.web.CurrentUser;
import np.com.lims.common.web.UploadContentTypes;
import np.com.lims.inquiry.dto.InquiryDtos.AddMessageRequest;
import np.com.lims.inquiry.dto.InquiryDtos.CreateTicketRequest;
import np.com.lims.inquiry.dto.InquiryDtos.TicketDetailDto;
import np.com.lims.inquiry.dto.InquiryDtos.TicketSummaryDto;
import np.com.lims.inquiry.dto.InquiryDtos.UnreadCountDto;
import np.com.lims.inquiry.entity.ClinicTicket;
import np.com.lims.inquiry.entity.ClinicTicketMessage;
import np.com.lims.inquiry.entity.TicketCategory;
import np.com.lims.inquiry.entity.TicketSenderType;
import np.com.lims.inquiry.entity.TicketStatus;
import np.com.lims.user.entity.User;
import np.com.lims.user.repository.UserRepository;
import org.springframework.core.io.ByteArrayResource;
import org.springframework.core.io.Resource;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.Set;

@Service
@Transactional
public class ClinicInquiryService {

    public static final long MAX_FILE_SIZE = 15 * 1024 * 1024; // 15 MB

    private final ClinicTicketRepository ticketRepository;
    private final ClinicTicketMessageRepository messageRepository;
    private final UserRepository userRepository;
    private final SequenceService sequenceService;

    public ClinicInquiryService(ClinicTicketRepository ticketRepository,
                                ClinicTicketMessageRepository messageRepository,
                                UserRepository userRepository,
                                SequenceService sequenceService) {
        this.ticketRepository = ticketRepository;
        this.messageRepository = messageRepository;
        this.userRepository = userRepository;
        this.sequenceService = sequenceService;
    }

    public TicketDetailDto createTicket(CreateTicketRequest req) {
        return createTicket(req, null);
    }

    public TicketDetailDto createTicket(CreateTicketRequest req, MultipartFile file) {
        Long orgId = TenantContext.require();
        Long userId = CurrentUser.userId();
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User", userId));

        String ticketNumber = sequenceService.nextGlobalFormatted("TICKET_NUMBER", "TCK-", 6);
        ClinicTicket ticket = ClinicTicket.create(ticketNumber, currentUser, req.subject(), req.category(), req.priority());
        ticket.setClinicHasUnread(false);
        ticket = ticketRepository.save(ticket);

        ClinicTicketMessage message = ClinicTicketMessage.create(ticket, currentUser, TicketSenderType.CLINIC, req.message(), false);
        attachFileIfPresent(message, file);
        ticket.addMessage(message);
        messageRepository.save(message);

        return TicketDetailDto.from(ticket, List.of(message));
    }

    @Transactional(readOnly = true)
    public Page<TicketSummaryDto> listTickets(TicketStatus status, Pageable pageable) {
        return listTickets(status, null, null, pageable);
    }

    @Transactional(readOnly = true)
    public Page<TicketSummaryDto> listTickets(TicketStatus status, TicketCategory category, String query, Pageable pageable) {
        Long orgId = TenantContext.require();
        String q = (query != null && !query.isBlank()) ? query.trim() : null;
        return ticketRepository.findByClinic(orgId, status, category, q, pageable).map(TicketSummaryDto::from);
    }

    public TicketDetailDto getTicket(Long id) {
        Long orgId = TenantContext.require();
        ClinicTicket ticket = ticketRepository.findByIdAndOrganization(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Ticket", id));

        if (ticket.isClinicHasUnread()) {
            ticket.setClinicHasUnread(false);
            ticketRepository.save(ticket);
        }

        List<ClinicTicketMessage> messages = messageRepository.findAllForClinic(id);
        return TicketDetailDto.from(ticket, messages);
    }

    public TicketDetailDto addReply(Long id, AddMessageRequest req) {
        return addReply(id, req, null);
    }

    public TicketDetailDto addReply(Long id, AddMessageRequest req, MultipartFile file) {
        Long orgId = TenantContext.require();
        ClinicTicket ticket = ticketRepository.findByIdAndOrganization(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Ticket", id));

        Long userId = CurrentUser.userId();
        User currentUser = userRepository.findById(userId)
                .orElseThrow(() -> ApiException.notFound("User", userId));

        // Clinic replies can never be internal notes
        ClinicTicketMessage message = ClinicTicketMessage.create(ticket, currentUser, TicketSenderType.CLINIC, req.message(), false);
        attachFileIfPresent(message, file);
        ticket.addMessage(message);

        // If the ticket was waiting on the clinic or resolved, reopen it to OPEN
        if (ticket.getStatus() == TicketStatus.WAITING_ON_CLINIC || ticket.getStatus() == TicketStatus.RESOLVED || ticket.getStatus() == TicketStatus.CLOSED) {
            ticket.reopen();
        }

        messageRepository.save(message);
        ticketRepository.save(ticket);

        List<ClinicTicketMessage> messages = messageRepository.findAllForClinic(id);
        return TicketDetailDto.from(ticket, messages);
    }

    public TicketDetailDto closeTicket(Long id) {
        Long orgId = TenantContext.require();
        ClinicTicket ticket = ticketRepository.findByIdAndOrganization(id, orgId)
                .orElseThrow(() -> ApiException.notFound("Ticket", id));

        ticket.markClosed();
        ticketRepository.save(ticket);

        List<ClinicTicketMessage> messages = messageRepository.findAllForClinic(id);
        return TicketDetailDto.from(ticket, messages);
    }

    @Transactional(readOnly = true)
    public UnreadCountDto getUnreadCount() {
        Long orgId = TenantContext.require();
        long count = ticketRepository.countByOrganizationIdAndClinicHasUnreadTrue(orgId);
        return new UnreadCountDto(count);
    }

    @Transactional(readOnly = true)
    public ResponseEntity<Resource> getAttachment(Long ticketId, Long messageId, boolean inline) {
        Long orgId = TenantContext.require();
        ClinicTicket ticket = ticketRepository.findByIdAndOrganization(ticketId, orgId)
                .orElseThrow(() -> ApiException.notFound("Ticket", ticketId));

        ClinicTicketMessage msg = messageRepository.findById(messageId)
                .filter(m -> m.getTicket().getId().equals(ticket.getId()) && !m.isInternalNote())
                .orElseThrow(() -> ApiException.notFound("Message", messageId));

        if (!msg.hasAttachment()) {
            throw ApiException.notFound("Attachment", messageId);
        }

        return buildAttachmentResponse(msg, inline);
    }

    /**
     * Shared by the clinic side and {@code PlatformInquiryService}: the same attachment is written
     * by one and read by the other, so the type it is stored as has to be decided in one place.
     * The browser's declared type is checked against {@link #ALLOWED_CONTENT_TYPES} and refused
     * outside it; the stored value is the validated canonical type, never the raw header, because
     * {@link #buildAttachmentResponse} echoes it back as the download's {@code Content-Type}.
     */
    public static void attachFileIfPresent(ClinicTicketMessage message, MultipartFile file) {
        if (file == null || file.isEmpty()) {
            return;
        }
        if (file.getSize() > MAX_FILE_SIZE) {
            throw new ApiException(ErrorCode.VALIDATION_FAILED, "Attachment size exceeds 15 MB limit");
        }
        String originalName = StringUtils.cleanPath(file.getOriginalFilename() != null ? file.getOriginalFilename() : "attachment");
        String contentType = resolveAttachmentContentType(file.getContentType(), originalName);
        try {
            byte[] bytes = file.getBytes();
            message.setAttachment(originalName, contentType, file.getSize(), bytes);
        } catch (IOException e) {
            throw new ApiException(ErrorCode.INTERNAL_ERROR, "Failed to read attachment contents");
        }
    }

    /**
     * Attachment downloads are served from the application's own origin, so a ticket attachment
     * must never be something a browser would execute there: {@code nosniff} stops the browser
     * second-guessing the type, {@code attachment} is the default, and {@code inline} is honoured
     * only for the passive formats in {@link #INLINE_CONTENT_TYPES}. Attachments stored before the
     * allow-list existed may hold any header the browser sent; those outside the list are served
     * as {@code application/octet-stream} so they can be saved but not rendered.
     */
    public static ResponseEntity<Resource> buildAttachmentResponse(ClinicTicketMessage msg, boolean inline) {
        ByteArrayResource resource = new ByteArrayResource(msg.getFileData());
        String stored = UploadContentTypes.canonical(msg.getFileType());
        boolean renderInline = inline && stored != null && INLINE_CONTENT_TYPES.contains(stored);
        String disposition = (renderInline ? "inline" : "attachment") + "; filename*=UTF-8''"
                + URLEncoder.encode(msg.getFileName(), StandardCharsets.UTF_8).replace("+", "%20");

        return ResponseEntity.ok()
                .header(HttpHeaders.CONTENT_DISPOSITION, disposition)
                .header("X-Content-Type-Options", "nosniff")
                .contentType(stored == null ? MediaType.APPLICATION_OCTET_STREAM : MediaType.parseMediaType(stored))
                .contentLength(msg.getFileSizeBytes() != null ? msg.getFileSizeBytes() : msg.getFileData().length)
                .body(resource);
    }

    // --- attachment content-type policy -------------------------------------------------------
    // The allow-list itself lives in common.web.UploadContentTypes, shared with
    // PatientDocumentService; these are re-exports so the inquiry module's callers keep working.

    /** Everything a ticket attachment may be stored as — and so everything a download may be served as. */
    public static final Set<String> ALLOWED_CONTENT_TYPES = UploadContentTypes.ALLOWED_CONTENT_TYPES;

    /** The subset a browser may render in-page: passive formats only. */
    public static final Set<String> INLINE_CONTENT_TYPES = UploadContentTypes.INLINE_CONTENT_TYPES;

    static String resolveAttachmentContentType(String declared, String fileName) {
        return UploadContentTypes.resolve(declared, fileName, "attachment");
    }
}
