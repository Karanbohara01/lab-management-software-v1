package np.com.lims.billing.web;

import jakarta.validation.Valid;
import np.com.lims.billing.BillingCounterService;
import np.com.lims.billing.dto.BillingCounterDtos.CatalogItem;
import np.com.lims.billing.dto.BillingCounterDtos.CloseShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CollectSplitRequest;
import np.com.lims.billing.dto.BillingCounterDtos.CounterDashboardStats;
import np.com.lims.billing.dto.BillingCounterDtos.DeclineItemRequest;
import np.com.lims.billing.dto.BillingCounterDtos.LabOrderLineItem;
import np.com.lims.billing.dto.BillingCounterDtos.OpenShiftRequest;
import np.com.lims.billing.dto.BillingCounterDtos.PendingDueItem;
import np.com.lims.billing.dto.BillingCounterDtos.QuickBillRequest;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemsRequest;
import np.com.lims.billing.dto.BillingCounterDtos.SettleItemsResponse;
import np.com.lims.billing.dto.BillingCounterDtos.ShiftSummary;
import np.com.lims.billing.dto.BillingDtos;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/billing-counter")
public class BillingCounterController {

    private final BillingCounterService counterService;

    public BillingCounterController(BillingCounterService counterService) {
        this.counterService = counterService;
    }

    @GetMapping("/catalog")
    @PreAuthorize("hasAuthority('PERM_INVOICE_READ')")
    public List<CatalogItem> catalog(
            @RequestParam(required = false) String category,
            @RequestParam(required = false) String query) {
        return counterService.catalog(category, query);
    }

    @GetMapping("/stats")
    @PreAuthorize("hasAuthority('PERM_INVOICE_READ')")
    public CounterDashboardStats stats() {
        return counterService.stats();
    }

    @GetMapping("/pending-dues")
    @PreAuthorize("hasAuthority('PERM_INVOICE_READ')")
    public List<PendingDueItem> pendingDues(@RequestParam(required = false) String query) {
        return counterService.pendingDues(query);
    }

    @PostMapping("/quick-bill")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_INVOICE_WRITE')")
    public BillingDtos.Detail quickBill(@Valid @RequestBody QuickBillRequest request) {
        return counterService.quickBill(request);
    }

    @PostMapping("/invoices/{id}/collect")
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public BillingDtos.Detail collectSplit(
            @PathVariable Long id,
            @Valid @RequestBody CollectSplitRequest request) {
        return counterService.collectSplit(id, request);
    }

    @PostMapping("/settle-items")
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public SettleItemsResponse settleItems(@Valid @RequestBody SettleItemsRequest request) {
        return counterService.settleItems(request);
    }

    @PostMapping("/decline-item")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @PreAuthorize("hasAuthority('PERM_INVOICE_WRITE')")
    public void declineItem(@Valid @RequestBody DeclineItemRequest request) {
        counterService.declineItem(request);
    }

    @GetMapping("/lab-orders/{orderId}/items")
    @PreAuthorize("hasAuthority('PERM_INVOICE_READ')")
    public List<LabOrderLineItem> labOrderItems(@PathVariable Long orderId) {
        return counterService.getLabOrderItems(orderId);
    }

    @DeleteMapping("/lab-orders/{orderId}/items/{itemId}")
    @PreAuthorize("hasAuthority('PERM_INVOICE_WRITE')")
    public List<LabOrderLineItem> removeLabOrderItem(
            @PathVariable Long orderId,
            @PathVariable Long itemId) {
        return counterService.removeLabOrderItem(orderId, itemId);
    }

    @GetMapping("/shifts/active")
    @PreAuthorize("hasAuthority('PERM_INVOICE_READ')")
    public ShiftSummary activeShift() {
        return counterService.activeShift();
    }

    @GetMapping("/shifts")
    @PreAuthorize("hasAuthority('PERM_INVOICE_READ')")
    public List<ShiftSummary> shifts() {
        return counterService.shiftHistory();
    }

    @PostMapping("/shifts/open")
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public ShiftSummary openShift(@Valid @RequestBody OpenShiftRequest request) {
        return counterService.openShift(request);
    }

    @PostMapping("/shifts/{id}/close")
    @PreAuthorize("hasAuthority('PERM_PAYMENT_WRITE')")
    public ShiftSummary closeShift(
            @PathVariable Long id,
            @Valid @RequestBody CloseShiftRequest request) {
        return counterService.closeShift(id, request);
    }
}
