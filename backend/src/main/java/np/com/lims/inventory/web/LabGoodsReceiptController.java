package np.com.lims.inventory.web;

import jakarta.validation.Valid;
import np.com.lims.common.api.PageResponse;
import np.com.lims.inventory.LabGoodsReceiptService;
import np.com.lims.inventory.dto.InventoryDtos.*;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PageableDefault;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

/**
 * Receiving a supplier's bill as a whole — several items, one invoice, one posting — rather than
 * one item at a time from its own detail screen. Mirrors how pharmacy GRN already works.
 */
@RestController
@RequestMapping("/inventory/goods-receipts")
public class LabGoodsReceiptController {

    private final LabGoodsReceiptService service;

    public LabGoodsReceiptController(LabGoodsReceiptService service) {
        this.service = service;
    }

    @GetMapping
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public PageResponse<GoodsReceiptListRow> list(
            @RequestParam(required = false) Long supplierId,
            @PageableDefault(size = 20, sort = "receivedDate", direction = Sort.Direction.DESC) Pageable pageable) {
        return PageResponse.from(service.search(supplierId, pageable));
    }

    @GetMapping("/{id}")
    @PreAuthorize("hasAuthority('PERM_INVENTORY_READ')")
    public GoodsReceiptResponse get(@PathVariable Long id) {
        return service.get(id);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    @PreAuthorize("hasAuthority('PERM_INVENTORY_WRITE')")
    public GoodsReceiptResponse receive(@Valid @RequestBody GoodsReceiptRequest request) {
        return service.receive(request);
    }
}
