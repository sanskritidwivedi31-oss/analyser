# Cancellation impact analysis

## Totals (from the records analysed)
- Method A total sales: 20,533,741.92
- Method B total sales: 19,068,064.69
- Difference (B - A): -1,465,677.23 (-7.14% of A)
- Matched cancellation value: -785,046.38
- Unmatched cancellation value: -680,630.85
- Unmatched policy used: include

## Counts
- rows_input_after_overlap_removal: 1044848
- cross_sheet_overlap: {'applied': True, 'rows_dropped': 22523, 'overlap_window': ['2010-12-01 08:26:00', '2010-12-09 20:01:00'], 'later_sheet_rows_in_window_not_matched': 0}
- non_product_rows_flagged: 5830
- non_product_rows_excluded: 0
- valid_sale_lines: 1019654
- cancellation_lines_total: 19165
- cancellation_invoices: 8292
- cancellation_lines_supported: 19164
- cancellation_lines_unsupported_excluded: 1
- non_cancellation_lines_excluded_as_invalid: 6029
- cancel_match_status_lines: {'matched': 16147, 'unmatched': 2895, 'partial': 122}
- unmatched_reasons_lines: {'no_prior_purchase_found': 2177, 'no_customer_id': 718, 'units_exceed_prior_purchases': 122}
- cancelled_units_total: 478964.0
- cancelled_units_matched: 452727.0
- cancelled_units_unmatched: 26237.0
- products_total: 4760
- products_rank_changed: 4725
- products_with_cancellations: 2898
- products_negative_sales_B: 29
- spearman_rank_correlation_A_vs_B: 0.994142207409162

## Largest rank changes (top 15)
  stock_code                       description    sales_A     sales_B  cancellation_impact  rank_A  rank_B  rank_change
           M                            Manual 339629.940  -83309.140           -422939.08       1    4759        -4758
       23843       PAPER CRAFT , LITTLE BIRDIE 168469.600       0.000           -168469.60       6    4720        -4714
   AMAZONFEE                        AMAZON FEE  20467.800 -221520.500           -241988.30     208    4760        -4552
      79323B               BLACK CHERRY LIGHTS   1572.450      15.250             -1557.20    2010    4524        -2514
      72045D      ROSES ON BLUE TEACUP CANDLE     918.650      66.890              -851.76    2605    4209        -1604
       23113             PANTRY CHOPPING BOARD   5868.500    1065.440             -4803.06     786    2386        -1600
BANK CHARGES                      Bank Charges    519.241  -35482.249            -36001.49    3165    4758        -1593
       20715         LITTLE FLOWER SHOPPER BAG    424.000       0.000              -424.00    3298    4720        -1422
           D                          Discount    397.890  -12879.630            -13277.52    3344    4757        -1413
      47587A           PINK FAIRY CAKE COASTER   1099.880     235.880              -864.00    2397    3642        -1245
      44217M      MULTICOLOUR FEATHERS CURTAIN    236.400       0.000              -236.40    3670    4720        -1050
       23056 FLOWERS CHANDELIER T-LIGHT HOLDER   2916.870    1057.800             -1859.07    1360    2394        -1034
       23166    MEDIUM CERAMIC TOP STORAGE JAR  81700.920    4221.280            -77479.64      11    1019        -1008
      79323G               GOLD  CHERRY LIGHTS   2007.880     889.430             -1118.45    1751    2605         -854
           S                           SAMPLES    136.850   -6000.850             -6137.70    3938    4755         -817

## Largest cancellation impact (top 15, most negative)
  stock_code                        description    sales_A     sales_B  cancellation_impact  rank_A  rank_B  rank_change
           M                             Manual 339629.940  -83309.140           -422939.08       1    4759        -4758
   AMAZONFEE                         AMAZON FEE  20467.800 -221520.500           -241988.30     208    4760        -4552
       23843        PAPER CRAFT , LITTLE BIRDIE 168469.600       0.000           -168469.60       6    4720        -4714
       23166     MEDIUM CERAMIC TOP STORAGE JAR  81700.920    4221.280            -77479.64      11    1019        -1008
BANK CHARGES                       Bank Charges    519.241  -35482.249            -36001.49    3165    4758        -1593
       22423           REGENCY CAKESTAND 3 TIER 331084.270  314513.470            -16570.80       2       1            1
        POST                            POSTAGE 125682.420  110430.410            -15252.01       9       8            1
           D                           Discount    397.890  -12879.630            -13277.52    3344    4757        -1413
      85123A WHITE HANGING HEART T-LIGHT HOLDER 261509.930  252122.830             -9387.10       4       3            1
        CRUK                    CRUK Commission      0.000   -7933.430             -7933.43    4746    4756          -10
       71477  COLOUR GLASS. STAR T-LIGHT HOLDER  44708.150   37544.030             -7164.12      61      75          -14
       21108 FAIRY CAKE FLANNEL ASSORTED COLOUR  25435.570   18821.200             -6614.37     153     222          -69
      79323W                WHITE CHERRY LIGHTS  18048.720   11627.620             -6421.10     242     386         -144
           S                            SAMPLES    136.850   -6000.850             -6137.70    3938    4755         -817
       21843           RED RETROSPOT CAKE STAND  65189.950   59919.700             -5270.25      22      21            1

## Assumptions
1. Line sales = Quantity x Price. Product = StockCode (upper-cased and stripped, so '85123a' and '85123A' are one product). The displayed description is the most frequent non-null description for that StockCode.
2. A cancellation is any row whose Invoice (as text, upper-cased) starts with 'C'.
3. Method A uses non-cancellation rows with Quantity > 0 and Price > 0. Non-'C' rows with negative quantity or zero/negative price (adjustments, write-offs, free items) are NOT sales and NOT cancellations; they are excluded from both methods and only counted in the summary.
4. A cancellation line is 'supported' (eligible for Method B) only if Quantity < 0 and Price > 0. Other 'C' lines are excluded from Method B and counted as unsupported.
5. The dataset has no field linking a cancellation to its original invoice, so matching is inferred: same Customer ID + same StockCode, with the original purchase dated on or before the cancellation. Each original unit can be cancelled at most once (units are allocated against a remaining-quantity ledger, most recent prior purchase first).
6. Cancellation value uses the cancellation line's own Price (the recorded refund), not the original line's price.
7. Cancellation lines with no Customer ID, with no earlier purchase of the product by that customer in the data, or whose units exceed what the ledger still holds, are 'unmatched' (fully or for the excess units).
8. unmatched_policy='include' (default): unmatched units still reduce Method B, because the record itself is a negative sale. unmatched_policy='matched_only': only the matched units reduce Method B. Matched and unmatched impact are always reported in separate columns, so either view can be read from the same table.
9. Double counting is prevented structurally: Method A contains only non-'C' rows, the cancellation set contains only 'C' rows, and Method B = Method A + cancellation values, so a line can never enter twice. The ledger stops a unit from being cancelled twice in the matched figures. Run-time assertions check disjointness and reconciliation.
10. If the input has a '_sheet' column (as produced by load_raw_dataset for the two-worksheet Excel file), rows of later sheets that are identical to rows of the first sheet inside the date range both sheets cover are dropped once, so overlapping periods are not counted twice. Repeats inside one sheet are kept (they may be genuine repeated lines).

## Limitations
1. Matching is inferential (no invoice reference exists). Matched vs unmatched is an approximation; totals for Method B under 'include' do not depend on matching, only the matched/unmatched split does.
2. Originals that happened before the dataset's first date cannot be seen, so early cancellations will often look unmatched even if a real original exists.
3. Customers without a Customer ID cannot be matched at all.
4. Cancellations may be partial refunds, price corrections or restocking events rather than returns of a specific sale; the data does not say.
5. Method B is net of recorded cancellations, not a measure of true profit or revenue after returns outside this dataset.
6. Non-product codes (postage, fees, manual adjustments, gift vouchers) are flagged with a configurable list (NON_PRODUCT_CODES) and kept by default. They can distort product rankings; review the flag, or set exclude_non_product=True.
7. Rank ties share the lowest rank ('min' method). Products with zero sales in a method tie at the bottom of that ranking.
8. Exact duplicate rows inside one sheet are not removed here; apply the Task 2 duplicate decision before calling analyze() if you want them excluded.