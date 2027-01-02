package np.com.lims.ivf.web;

import jakarta.validation.Valid;
import np.com.lims.ivf.dto.IvfDtos.*;
import np.com.lims.ivf.service.IvfService;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDate;
import java.util.List;

@RestController
@RequestMapping("/ivf")
public class IvfController {

    private final IvfService ivfService;

    public IvfController(IvfService ivfService) {
        this.ivfService = ivfService;
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public IvfStatsResponse getStats() {
        return ivfService.getStats();
    }

    // --- Couples ---
    @GetMapping("/couples")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public List<CoupleResponse> listCouples(@RequestParam(required = false) String search) {
        return ivfService.listCouples(search);
    }

    @PostMapping("/couples")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IVF_WRITE')")
    public CoupleResponse createCouple(@Valid @RequestBody CoupleCreateRequest req) {
        return ivfService.createCouple(req);
    }

    @PostMapping("/couples/{id}/consent")
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public CoupleResponse saveCoupleConsent(@PathVariable Long id, @RequestBody CoupleConsentRequest req) {
        return ivfService.saveCoupleConsent(id, req);
    }

    // --- Cycles ---
    @GetMapping("/cycles")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public List<CycleResponse> listCycles(@RequestParam(required = false) Long coupleId) {
        return ivfService.listCycles(coupleId);
    }

    @PostMapping("/cycles")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IVF_WRITE')")
    public CycleResponse createCycle(@Valid @RequestBody CycleCreateRequest req) {
        return ivfService.createCycle(req);
    }

    @PatchMapping("/cycles/{id}")
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public CycleResponse updateCycle(@PathVariable Long id, @RequestBody CycleUpdateRequest req) {
        return ivfService.updateCycle(id, req);
    }

    @PostMapping("/cycles/{id}/payment")
    @PreAuthorize("hasAuthority('PERM_IVF_BILLING')")
    public CycleResponse recordCyclePayment(
            @PathVariable Long id,
            @RequestParam java.math.BigDecimal amount,
            @RequestParam(defaultValue = "CASH") String paymentMethod) {
        return ivfService.recordCyclePayment(id, amount, paymentMethod);
    }

    // --- Stimulation & Folliculometry ---
    @GetMapping("/cycles/{cycleId}/stimulation")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public List<StimulationDayResponse> listStimulationDays(@PathVariable Long cycleId) {
        return ivfService.listStimulationDays(cycleId);
    }

    @PostMapping("/stimulation")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public StimulationDayResponse addStimulationDay(@Valid @RequestBody StimulationDayRequest req) {
        return ivfService.addStimulationDay(req);
    }

    @DeleteMapping("/stimulation/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public void deleteStimulationDay(@PathVariable Long id) {
        ivfService.deleteStimulationDay(id);
    }

    // --- Embryology ---
    @GetMapping("/cycles/{cycleId}/embryos")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public List<EmbryoResponse> listEmbryos(@PathVariable Long cycleId) {
        return ivfService.listEmbryos(cycleId);
    }

    @PostMapping("/embryos")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public EmbryoResponse saveEmbryo(@Valid @RequestBody EmbryoRequest req) {
        return ivfService.saveEmbryo(req);
    }

    @PatchMapping("/embryos/{id}")
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public EmbryoResponse updateEmbryo(
            @PathVariable Long id,
            @RequestParam(required = false) String disposition,
            @RequestParam(required = false) String day5Grade) {
        return ivfService.updateEmbryoDisposition(id, disposition, day5Grade);
    }

    // --- Andrology ---
    @GetMapping("/andrology")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public List<AndrologyResponse> listAndrology(@RequestParam(required = false) Long coupleId) {
        return ivfService.listAndrology(coupleId);
    }

    @PostMapping("/andrology")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IVF_CLINICAL')")
    public AndrologyResponse createAndrology(@Valid @RequestBody AndrologyRequest req) {
        return ivfService.createAndrology(req);
    }

    // --- Cryopreservation Tank ---
    @GetMapping("/cryo")
    @PreAuthorize("hasAuthority('PERM_IVF_READ')")
    public List<CryoStrawResponse> listCryo(@RequestParam(required = false) Long coupleId) {
        return ivfService.listCryoStraws(coupleId);
    }

    @PostMapping("/cryo")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_IVF_WRITE')")
    public CryoStrawResponse createCryo(@Valid @RequestBody CryoStrawRequest req) {
        return ivfService.createCryoStraw(req);
    }

    @PatchMapping("/cryo/{id}")
    @PreAuthorize("hasAuthority('PERM_IVF_WRITE')")
    public CryoStrawResponse updateCryo(
            @PathVariable Long id,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) LocalDate nextExpiryDate) {
        return ivfService.updateCryoStatus(id, status, nextExpiryDate);
    }
}
