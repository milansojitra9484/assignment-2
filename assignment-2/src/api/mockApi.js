// Mock backend for the Bank Reconciliation assignment.
// Do not modify this file. Reviewers replace it with the original copy when testing.
// It has no dependencies and keeps all data in memory.

export class ApiError extends Error {
    constructor(status, code, message, details = null) {
        super(message);
        this.name = "ApiError";
        this.status = status;
        this.code = code;
        this.details = details;
    }
}

const DEFAULT_LATENCY = {
    getBankAccount: 150,
    listBookEntries: 300,
    listBankLines: 250,
    importBankLines: 600,
    listMatches: 200,
    saveMatches: 500,
};

const ACCOUNT = {
    id: "ACC-1",
    name: "Northwind Bank - Current Account",
    accountNumber: "XXXXXX4821",
    openingBalance: "245000.00",
    openingDate: "2026-04-01",
};

// Book entries of the company's bank ledger.
// type "debit" = money into the bank account, "credit" = money out of it.
const BOOK_ENTRIES = [
    {"id":"BE-0001","postedAt":"2026-04-01T04:39:00Z","type":"debit","amount":"46626.84","chequeNo":null,"narration":"Receipt - Joshi Furnishings","status":"posted"},
    {"id":"BE-0002","postedAt":"2026-04-01T11:36:00Z","type":"credit","amount":"23283.00","chequeNo":null,"narration":"Payment - Metro Packaging","status":"posted"},
    {"id":"BE-0003","postedAt":"2026-04-02T05:30:00Z","type":"credit","amount":"18500.00","chequeNo":"000451","narration":"Cheque 451 - Raj Steel","status":"posted"},
    {"id":"BE-0004","postedAt":"2026-04-02T11:15:00Z","type":"debit","amount":"41417.00","chequeNo":null,"narration":"Receipt - Joshi Furnishings","status":"posted"},
    {"id":"BE-0005","postedAt":"2026-04-03T06:18:00Z","type":"credit","amount":"6644.76","chequeNo":null,"narration":"Payment - Shakti Glassware","status":"posted"},
    {"id":"BE-0006","postedAt":"2026-04-05T05:54:00Z","type":"debit","amount":"28241.08","chequeNo":null,"narration":"Receipt - Nair Home Decor","status":"posted"},
    {"id":"BE-0007","postedAt":"2026-04-06T05:40:00Z","type":"debit","amount":"49702.92","chequeNo":null,"narration":"Receipt - Iyer Appliances","status":"posted"},
    {"id":"BE-0008","postedAt":"2026-04-07T07:57:00Z","type":"debit","amount":"40836.00","chequeNo":null,"narration":"Receipt - Singh Lighting","status":"posted"},
    {"id":"BE-0009","postedAt":"2026-04-08T07:58:00Z","type":"debit","amount":"38685.28","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0010","postedAt":"2026-04-09T03:34:00Z","type":"debit","amount":"51926.00","chequeNo":null,"narration":"Receipt - Verma Hardware","status":"posted"},
    {"id":"BE-0011","postedAt":"2026-04-09T03:48:00Z","type":"credit","amount":"10951.97","chequeNo":null,"narration":"Payment - Ganga Textiles","status":"posted"},
    {"id":"BE-0012","postedAt":"2026-04-10T06:35:00Z","type":"credit","amount":"10000.00","chequeNo":"CHQ 452","narration":"Cheque 452 - Sunrise Plastics","status":"posted"},
    {"id":"BE-0013","postedAt":"2026-04-10T14:04:00Z","type":"credit","amount":"6550.00","chequeNo":null,"narration":"Payment - Power Utilities","status":"posted"},
    {"id":"BE-0014","postedAt":"2026-04-11T06:27:00Z","type":"credit","amount":"7774.56","chequeNo":null,"narration":"Payment - Raj Steel","status":"posted"},
    {"id":"BE-0015","postedAt":"2026-04-12T04:07:00Z","type":"debit","amount":"31163.47","chequeNo":null,"narration":"Receipt - Pillai Agencies","status":"posted"},
    {"id":"BE-0016","postedAt":"2026-04-12T04:42:00Z","type":"credit","amount":"12382.05","chequeNo":null,"narration":"Payment - Acme Logistics","status":"posted"},
    {"id":"BE-0017","postedAt":"2026-04-13T10:50:00Z","type":"credit","amount":"10000.00","chequeNo":null,"narration":"Payment - Acme Logistics (freight April)","status":"posted"},
    {"id":"BE-0018","postedAt":"2026-04-14T11:34:00Z","type":"debit","amount":"58146.05","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0019","postedAt":"2026-04-14T12:08:00Z","type":"debit","amount":"28584","chequeNo":null,"narration":"Receipt - Nair Home Decor","status":"posted"},
    {"id":"BE-0020","postedAt":"2026-04-15T04:47:00Z","type":"credit","amount":"21396.95","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0021","postedAt":"2026-04-15T05:00:00Z","type":"debit","amount":"25000.00","chequeNo":null,"narration":"Receipt - Mehta & Sons","status":"cancelled"},
    {"id":"BE-0022","postedAt":"2026-04-15T05:00:00Z","type":"debit","amount":"25000","chequeNo":null,"narration":"Receipt - Mehta & Sons (re-entered)","status":"posted"},
    {"id":"BE-0023","postedAt":"2026-04-16T07:50:00Z","type":"debit","amount":"52877.54","chequeNo":null,"narration":"Receipt - Iyer Appliances","status":"posted"},
    {"id":"BE-0024","postedAt":"2026-04-17T10:15:00Z","type":"debit","amount":"33040.00","chequeNo":null,"narration":"Receipt - Sharma Enterprises","status":"posted"},
    {"id":"BE-0025","postedAt":"2026-04-17T11:56:00Z","type":"credit","amount":"26282.29","chequeNo":null,"narration":"Payment - City Courier","status":"posted"},
    {"id":"BE-0026","postedAt":"2026-04-18T06:12:00Z","type":"credit","amount":"25575.21","chequeNo":null,"narration":"Payment - Ganga Textiles","status":"posted"},
    {"id":"BE-0027","postedAt":"2026-04-20T07:07:00Z","type":"debit","amount":"8042.52","chequeNo":null,"narration":"Receipt - Bose Retail","status":"posted"},
    {"id":"BE-0028","postedAt":"2026-04-20T07:44:00Z","type":"credit","amount":"36545.46","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0029","postedAt":"2026-04-20T08:17:00Z","type":"credit","amount":"22862","chequeNo":null,"narration":"Payment - Raj Steel","status":"posted"},
    {"id":"BE-0030","postedAt":"2026-04-20T09:12:00Z","type":"debit","amount":"7693.85","chequeNo":null,"narration":"Receipt - Menon Supplies","status":"posted"},
    {"id":"BE-0031","postedAt":"2026-04-21T03:37:00Z","type":"credit","amount":"4001.00","chequeNo":null,"narration":"Payment - Power Utilities","status":"posted"},
    {"id":"BE-0032","postedAt":"2026-04-21T08:04:00Z","type":"debit","amount":"19814","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0033","postedAt":"2026-04-22T07:40:00Z","type":"debit","amount":"125000.00","chequeNo":null,"narration":"Receipt - Patel Distributors (bulk order)","status":"posted"},
    {"id":"BE-0034","postedAt":"2026-04-22T12:39:00Z","type":"credit","amount":"2066.00","chequeNo":null,"narration":"Payment - Ganga Textiles","status":"posted"},
    {"id":"BE-0035","postedAt":"2026-04-24T05:04:00Z","type":"debit","amount":"15866.12","chequeNo":null,"narration":"Receipt - Menon Supplies","status":"posted"},
    {"id":"BE-0036","postedAt":"2026-04-24T05:33:00Z","type":"credit","amount":"4271.50","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0037","postedAt":"2026-04-24T08:09:00Z","type":"credit","amount":"9907.00","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0038","postedAt":"2026-04-24T09:31:00Z","type":"credit","amount":"32844.00","chequeNo":null,"narration":"Payment - City Courier","status":"posted"},
    {"id":"BE-0039","postedAt":"2026-04-26T11:20:00Z","type":"credit","amount":"30108.87","chequeNo":null,"narration":"Payment - Orient Fabrics","status":"posted"},
    {"id":"BE-0040","postedAt":"2026-04-26T13:49:00Z","type":"debit","amount":"44411.49","chequeNo":null,"narration":"Receipt - Chopra Mart","status":"posted"},
    {"id":"BE-0041","postedAt":"2026-04-27T04:45:00Z","type":"credit","amount":"120.00","chequeNo":null,"narration":"Staff tea","status":"posted"},
    {"id":"BE-0042","postedAt":"2026-04-27T10:04:00Z","type":"credit","amount":"34241","chequeNo":null,"narration":"Payment - Lotus Cookware","status":"posted"},
    {"id":"BE-0043","postedAt":"2026-04-27T12:10:00Z","type":"credit","amount":"120.00","chequeNo":null,"narration":"Staff tea","status":"posted"},
    {"id":"BE-0044","postedAt":"2026-04-27T13:03:00Z","type":"debit","amount":"13458.50","chequeNo":null,"narration":"Receipt - Sharma Enterprises","status":"posted"},
    {"id":"BE-0045","postedAt":"2026-04-28T06:00:00Z","type":"debit","amount":"5000.00","chequeNo":null,"narration":"Receipt - Gupta Trading Co (INV 2240)","status":"posted"},
    {"id":"BE-0046","postedAt":"2026-04-28T06:30:00Z","type":"credit","amount":"12400.00","chequeNo":"455","narration":"Cheque 455 - Deccan Ceramics","status":"posted"},
    {"id":"BE-0047","postedAt":"2026-04-29T08:30:00Z","type":"debit","amount":"6000.00","chequeNo":null,"narration":"Receipt - Gupta Trading Co (INV 2245)","status":"posted"},
    {"id":"BE-0048","postedAt":"2026-04-30T19:00:00Z","type":"debit","amount":"4000","chequeNo":null,"narration":"Receipt - Gupta Trading Co (INV 2251)","status":"posted"},
    {"id":"BE-0049","postedAt":"2026-04-30T19:45:00Z","type":"debit","amount":"7800.00","chequeNo":null,"narration":"Receipt - Kiran Stores","status":"posted"},
    {"id":"BE-0050","postedAt":"2026-05-01T08:33:00Z","type":"credit","amount":"18142.16","chequeNo":null,"narration":"Payment - City Courier","status":"posted"},
    {"id":"BE-0051","postedAt":"2026-05-02T11:46:00Z","type":"debit","amount":"30639.06","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0052","postedAt":"2026-05-02T12:50:00Z","type":"credit","amount":"23813.35","chequeNo":null,"narration":"Payment - Prime Woodcraft","status":"posted"},
    {"id":"BE-0053","postedAt":"2026-05-03T04:34:00Z","type":"debit","amount":"51163.00","chequeNo":null,"narration":"Receipt - Chopra Mart","status":"posted"},
    {"id":"BE-0054","postedAt":"2026-05-03T05:13:00Z","type":"debit","amount":"56183.21","chequeNo":null,"narration":"Receipt - Sharma Enterprises","status":"posted"},
    {"id":"BE-0055","postedAt":"2026-05-03T08:07:00Z","type":"debit","amount":"23794.00","chequeNo":null,"narration":"Receipt - Gupta Trading Co","status":"posted"},
    {"id":"BE-0056","postedAt":"2026-05-03T10:29:00Z","type":"debit","amount":"3415.00","chequeNo":null,"narration":"Receipt - Nair Home Decor","status":"posted"},
    {"id":"BE-0057","postedAt":"2026-05-04T10:20:00Z","type":"credit","amount":"30660.00","chequeNo":null,"narration":"Payment - Sunrise Plastics","status":"posted"},
    {"id":"BE-0058","postedAt":"2026-05-04T14:06:00Z","type":"debit","amount":"44476.12","chequeNo":null,"narration":"Receipt - Bose Retail","status":"posted"},
    {"id":"BE-0059","postedAt":"2026-05-05T12:50:00Z","type":"debit","amount":"17911.00","chequeNo":null,"narration":"Receipt - Nair Home Decor","status":"posted"},
    {"id":"BE-0060","postedAt":"2026-05-06T11:12:00Z","type":"debit","amount":"26804.24","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0061","postedAt":"2026-05-09T07:55:00Z","type":"debit","amount":"44802.52","chequeNo":null,"narration":"Receipt - Das Kitchenware","status":"posted"},
    {"id":"BE-0062","postedAt":"2026-05-10T10:26:00Z","type":"debit","amount":"11743.45","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0063","postedAt":"2026-05-12T09:23:00Z","type":"debit","amount":"24759.62","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0064","postedAt":"2026-05-13T12:51:00Z","type":"credit","amount":"27423.00","chequeNo":null,"narration":"Payment - Acme Logistics","status":"posted"},
    {"id":"BE-0065","postedAt":"2026-05-14T13:13:00Z","type":"debit","amount":"59645.00","chequeNo":null,"narration":"Receipt - Bose Retail","status":"posted"},
    {"id":"BE-0066","postedAt":"2026-05-15T11:33:00Z","type":"debit","amount":"26821.00","chequeNo":null,"narration":"Receipt - Joshi Furnishings","status":"posted"},
    {"id":"BE-0067","postedAt":"2026-05-15T13:51:00Z","type":"debit","amount":"43703.53","chequeNo":null,"narration":"Receipt - Singh Lighting","status":"posted"},
    {"id":"BE-0068","postedAt":"2026-05-17T07:30:00Z","type":"debit","amount":"50742.00","chequeNo":null,"narration":"Receipt - Patel Distributors","status":"posted"},
    {"id":"BE-0069","postedAt":"2026-05-18T06:37:00Z","type":"credit","amount":"11148.69","chequeNo":null,"narration":"Payment - Shakti Glassware","status":"posted"},
    {"id":"BE-0070","postedAt":"2026-05-18T13:09:00Z","type":"debit","amount":"46872.63","chequeNo":null,"narration":"Receipt - Patel Distributors","status":"posted"},
    {"id":"BE-0071","postedAt":"2026-05-19T04:00:00Z","type":"debit","amount":"23049.69","chequeNo":null,"narration":"Receipt - Pillai Agencies","status":"posted"},
    {"id":"BE-0072","postedAt":"2026-05-19T10:43:00Z","type":"credit","amount":"9538.55","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0073","postedAt":"2026-05-19T13:07:00Z","type":"credit","amount":"27803.95","chequeNo":null,"narration":"Payment - Lotus Cookware","status":"posted"},
    {"id":"BE-0074","postedAt":"2026-05-21T08:13:00Z","type":"debit","amount":"39691.00","chequeNo":null,"narration":"Receipt - Mehta & Sons","status":"posted"},
    {"id":"BE-0075","postedAt":"2026-05-21T09:36:00Z","type":"debit","amount":"32061.52","chequeNo":null,"narration":"Receipt - Joshi Furnishings","status":"posted"},
    {"id":"BE-0076","postedAt":"2026-05-21T13:45:00Z","type":"debit","amount":"44812.17","chequeNo":null,"narration":"Receipt - Chopra Mart","status":"posted"},
    {"id":"BE-0077","postedAt":"2026-05-22T08:11:00Z","type":"credit","amount":"24535.30","chequeNo":null,"narration":"Payment - Prime Woodcraft","status":"posted"},
    {"id":"BE-0078","postedAt":"2026-05-22T08:18:00Z","type":"debit","amount":"51131.00","chequeNo":null,"narration":"Receipt - Verma Hardware","status":"posted"},
    {"id":"BE-0079","postedAt":"2026-05-24T13:15:00Z","type":"debit","amount":"53291.94","chequeNo":null,"narration":"Receipt - Patel Distributors","status":"posted"},
    {"id":"BE-0080","postedAt":"2026-05-25T11:59:00Z","type":"credit","amount":"7709.06","chequeNo":null,"narration":"Payment - City Courier","status":"posted"},
    {"id":"BE-0081","postedAt":"2026-05-25T14:12:00Z","type":"debit","amount":"10338","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0082","postedAt":"2026-05-26T06:19:00Z","type":"credit","amount":"25142.47","chequeNo":null,"narration":"Payment - Power Utilities","status":"posted"},
    {"id":"BE-0083","postedAt":"2026-05-26T13:51:00Z","type":"credit","amount":"5025.53","chequeNo":null,"narration":"Payment - Metro Packaging","status":"posted"},
    {"id":"BE-0084","postedAt":"2026-05-26T14:28:00Z","type":"credit","amount":"17920.00","chequeNo":null,"narration":"Payment - Orient Fabrics","status":"posted"},
    {"id":"BE-0085","postedAt":"2026-05-27T14:28:00Z","type":"debit","amount":"49479.71","chequeNo":null,"narration":"Receipt - Joshi Furnishings","status":"posted"},
    {"id":"BE-0086","postedAt":"2026-05-29T10:08:00Z","type":"debit","amount":"58304.57","chequeNo":null,"narration":"Receipt - Bose Retail","status":"posted"},
    {"id":"BE-0087","postedAt":"2026-05-29T12:24:00Z","type":"debit","amount":"38522.49","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0088","postedAt":"2026-05-30T07:38:00Z","type":"debit","amount":"6642.00","chequeNo":null,"narration":"Receipt - Gupta Trading Co","status":"posted"},
    {"id":"BE-0089","postedAt":"2026-05-30T09:21:00Z","type":"debit","amount":"24067","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0090","postedAt":"2026-05-31T13:41:00Z","type":"debit","amount":"56698.00","chequeNo":null,"narration":"Receipt - Sharma Enterprises","status":"posted"},
    {"id":"BE-0091","postedAt":"2026-06-01T05:25:00Z","type":"credit","amount":"25152.00","chequeNo":null,"narration":"Payment - Raj Steel","status":"posted"},
    {"id":"BE-0092","postedAt":"2026-06-03T05:32:00Z","type":"credit","amount":"33737.49","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0093","postedAt":"2026-06-03T14:11:00Z","type":"credit","amount":"33571","chequeNo":null,"narration":"Payment - Shakti Glassware","status":"posted"},
    {"id":"BE-0094","postedAt":"2026-06-04T07:22:00Z","type":"debit","amount":"57913.83","chequeNo":null,"narration":"Receipt - Pillai Agencies","status":"posted"},
    {"id":"BE-0095","postedAt":"2026-06-04T11:14:00Z","type":"debit","amount":"15178.61","chequeNo":null,"narration":"Receipt - Nair Home Decor","status":"posted"},
    {"id":"BE-0096","postedAt":"2026-06-07T14:19:00Z","type":"debit","amount":"56095.00","chequeNo":null,"narration":"Receipt - Verma Hardware","status":"posted"},
    {"id":"BE-0097","postedAt":"2026-06-08T04:18:00Z","type":"credit","amount":"1150.65","chequeNo":null,"narration":"Payment - City Courier","status":"posted"},
    {"id":"BE-0098","postedAt":"2026-06-08T11:47:00Z","type":"credit","amount":"26074","chequeNo":null,"narration":"Payment - Ganga Textiles","status":"posted"},
    {"id":"BE-0099","postedAt":"2026-06-09T06:30:00Z","type":"debit","amount":"3500.00","chequeNo":null,"narration":"Receipt - Bose Retail","status":"posted"},
    {"id":"BE-0100","postedAt":"2026-06-10T10:23:00Z","type":"debit","amount":"2478.00","chequeNo":null,"narration":"Receipt - Patel Distributors","status":"posted"},
    {"id":"BE-0101","postedAt":"2026-06-11T04:30:00Z","type":"debit","amount":"3500.00","chequeNo":null,"narration":"Receipt - Bose Retail","status":"posted"},
    {"id":"BE-0102","postedAt":"2026-06-12T03:30:00Z","type":"credit","amount":"7354.11","chequeNo":null,"narration":"Payment - Raj Steel","status":"posted"},
    {"id":"BE-0103","postedAt":"2026-06-12T06:55:00Z","type":"credit","amount":"19536.00","chequeNo":null,"narration":"Payment - Sunrise Plastics","status":"posted"},
    {"id":"BE-0104","postedAt":"2026-06-12T12:18:00Z","type":"debit","amount":"52068.00","chequeNo":null,"narration":"Receipt - Gupta Trading Co","status":"posted"},
    {"id":"BE-0105","postedAt":"2026-06-13T05:19:00Z","type":"debit","amount":"9708.73","chequeNo":null,"narration":"Receipt - Menon Supplies","status":"posted"},
    {"id":"BE-0106","postedAt":"2026-06-13T09:51:00Z","type":"debit","amount":"42329.67","chequeNo":null,"narration":"Receipt - Rao Electricals","status":"posted"},
    {"id":"BE-0107","postedAt":"2026-06-13T11:40:00Z","type":"debit","amount":"27548.80","chequeNo":null,"narration":"Receipt - Pillai Agencies","status":"posted"},
    {"id":"BE-0108","postedAt":"2026-06-14T05:30:00Z","type":"debit","amount":"22500.00","chequeNo":null,"narration":"Receipt - Verma Hardware (cheque)","status":"posted"},
    {"id":"BE-0109","postedAt":"2026-06-14T11:58:00Z","type":"credit","amount":"19959.00","chequeNo":null,"narration":"Payment - Deccan Ceramics","status":"posted"},
    {"id":"BE-0110","postedAt":"2026-06-14T12:30:00Z","type":"debit","amount":"2000.00","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0111","postedAt":"2026-06-15T04:37:00Z","type":"debit","amount":"13224.61","chequeNo":null,"narration":"Receipt - Kiran Stores","status":"posted"},
    {"id":"BE-0112","postedAt":"2026-06-15T06:14:00Z","type":"debit","amount":"6879.30","chequeNo":null,"narration":"Receipt - Das Kitchenware","status":"posted"},
    {"id":"BE-0113","postedAt":"2026-06-15T07:46:00Z","type":"credit","amount":"33483.00","chequeNo":null,"narration":"Payment - Raj Steel","status":"posted"},
    {"id":"BE-0114","postedAt":"2026-06-15T13:46:00Z","type":"debit","amount":"56652.92","chequeNo":null,"narration":"Receipt - Verma Hardware","status":"posted"},
    {"id":"BE-0115","postedAt":"2026-06-16T04:30:00Z","type":"debit","amount":"2000.00","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0116","postedAt":"2026-06-16T08:36:00Z","type":"debit","amount":"4272.84","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0117","postedAt":"2026-06-16T11:54:00Z","type":"debit","amount":"47859.62","chequeNo":null,"narration":"Receipt - Singh Lighting","status":"posted"},
    {"id":"BE-0118","postedAt":"2026-06-18T06:53:00Z","type":"debit","amount":"9374.83","chequeNo":null,"narration":"Receipt - Sharma Enterprises","status":"posted"},
    {"id":"BE-0119","postedAt":"2026-06-18T12:31:00Z","type":"credit","amount":"16219.94","chequeNo":null,"narration":"Payment - Ganga Textiles","status":"posted"},
    {"id":"BE-0120","postedAt":"2026-06-19T05:26:00Z","type":"debit","amount":"44826.06","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0121","postedAt":"2026-06-19T10:15:00Z","type":"debit","amount":"2173.00","chequeNo":null,"narration":"Receipt - Reddy Interiors","status":"posted"},
    {"id":"BE-0122","postedAt":"2026-06-21T09:30:00Z","type":"credit","amount":"9000.00","chequeNo":"461","narration":"Cheque 461 - Metro Packaging","status":"posted"},
    {"id":"BE-0123","postedAt":"2026-06-23T11:28:00Z","type":"debit","amount":"17866.00","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0124","postedAt":"2026-06-24T13:16:00Z","type":"debit","amount":"57535.27","chequeNo":null,"narration":"Receipt - Khan Traders","status":"posted"},
    {"id":"BE-0125","postedAt":"2026-06-26T06:11:00Z","type":"debit","amount":"10228.99","chequeNo":null,"narration":"Receipt - Rao Electricals","status":"posted"},
    {"id":"BE-0126","postedAt":"2026-06-26T08:46:00Z","type":"debit","amount":"59381.22","chequeNo":null,"narration":"Receipt - Das Kitchenware","status":"posted"},
    {"id":"BE-0127","postedAt":"2026-06-26T11:07:00Z","type":"debit","amount":"53367.64","chequeNo":null,"narration":"Receipt - Das Kitchenware","status":"posted"},
    {"id":"BE-0128","postedAt":"2026-06-27T11:44:00Z","type":"debit","amount":"34965.05","chequeNo":null,"narration":"Receipt - Sharma Enterprises","status":"posted"},
    {"id":"BE-0129","postedAt":"2026-06-28T07:00:00Z","type":"debit","amount":"1842.00","chequeNo":null,"narration":"Receipt - Rao Electricals","status":"draft"},
    {"id":"BE-0130","postedAt":"2026-06-29T09:57:00Z","type":"debit","amount":"27853.08","chequeNo":null,"narration":"Receipt - Gupta Trading Co","status":"posted"},
    {"id":"BE-0131","postedAt":"2026-06-30T12:08:00Z","type":"debit","amount":"38595.91","chequeNo":null,"narration":"Receipt - Rao Electricals","status":"posted"},
    {"id":"BE-0132","postedAt":"2026-06-30T18:00:00Z","type":"credit","amount":"6300.00","chequeNo":null,"narration":"Payment - Power Utilities (June bill)","status":"posted"},
    {"id":"BE-0133","postedAt":"2026-06-30T20:30:00Z","type":"credit","amount":"4100.00","chequeNo":null,"narration":"Rent July - Prime Woodcraft","status":"posted"},
    {"id":"BE-0134","postedAt":"2026-07-01T04:30:00Z","type":"debit","amount":"2700.00","chequeNo":null,"narration":"Receipt - Chopra Mart","status":"posted"},
];

const MAX_PAGE = 100;
const clone = value => (value === undefined ? undefined : JSON.parse(JSON.stringify(value)));
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const toPaise = value => {
    const text = String(value ?? "").trim();
    if (!/^\d+(\.\d{1,2})?$/.test(text)) return NaN;
    const [whole, fraction = ""] = text.split(".");
    return Number(whole) * 100 + Number((fraction + "00").slice(0, 2));
};

let state;

const reset = () => {
    state = {
        book: BOOK_ENTRIES.map(entry => ({ ...entry, version: 1, matchId: null })),
        bankLines: [],
        matches: [],
        imports: new Map(),
        saveRequests: new Map(),
        latency: { ...DEFAULT_LATENCY },
        failures: {},
        calls: {},
        nextLine: 1,
        nextMatch: 1,
        nextImport: 1,
        nextEntry: BOOK_ENTRIES.length + 1,
    };
};
reset();

const request = async (endpoint, args, handler) => {
    state.calls[endpoint] = (state.calls[endpoint] || 0) + 1;
    const latency = state.latency[endpoint];
    const failure = state.failures[endpoint]?.shift();
    await wait(typeof latency === "function" ? latency(args) : latency);

    if (failure === "network") throw new ApiError(0, "NETWORK_ERROR", "Network request failed");
    if (typeof failure === "number") throw new ApiError(failure, "SERVER_ERROR", `Request failed with status ${failure}`);
    if (failure === "commit_then_timeout") {
        handler();
        throw new ApiError(0, "TIMEOUT", "Request timed out");
    }
    return clone(handler());
};

const page = (rows, sortKey, cursor, limit) => {
    const size = Math.max(1, Math.min(Number(limit) || 50, MAX_PAGE));
    const sorted = [...rows].sort((a, b) => (sortKey(a) < sortKey(b) ? -1 : sortKey(a) > sortKey(b) ? 1 : 0));
    const after = cursor ? decodeURIComponent(cursor) : null;
    const rest = after === null ? sorted : sorted.filter(row => sortKey(row) > after);
    const items = rest.slice(0, size);
    const nextCursor = rest.length > size ? encodeURIComponent(sortKey(items[items.length - 1])) : null;
    return { items, nextCursor };
};

const bookKey = entry => `${entry.postedAt}|${entry.id}`;
const lineKey = line => `${line.date}|${line.id}`;
const findBook = id => state.book.find(entry => entry.id === id);
const findLine = id => state.bankLines.find(line => line.id === id);

const DATE = /^\d{4}-\d{2}-\d{2}$/;

const applyChanges = (changes, { dryRun }) => {
    const book = new Map(state.book.map(entry => [entry.id, { ...entry }]));
    const lines = new Map(state.bankLines.map(line => [line.id, { ...line }]));
    const matches = new Map(state.matches.map(match => [match.id, clone(match)]));
    const conflicts = new Set();
    const created = [], removed = [];
    let nextMatch = state.nextMatch;

    const checkVersion = (record, expected) => {
        if (!expected || !(record.id in expected)) {
            throw new ApiError(422, "VALIDATION", `expectedVersions is missing ${record.id}`);
        }
        if (expected[record.id] !== record.version) conflicts.add(record.id);
    };

    for (const change of changes) {
        if (change?.type === "unmatch") {
            const match = matches.get(change.matchId);
            if (!match) { conflicts.add(change.matchId); continue; }
            const members = [...match.bankLineIds.map(id => lines.get(id)), ...match.bookEntryIds.map(id => book.get(id))];
            members.forEach(record => checkVersion(record, change.expectedVersions));
            members.forEach(record => { record.matchId = null; record.touched = true; });
            matches.delete(match.id);
            removed.push(match.id);
            continue;
        }
        if (change?.type !== "match") throw new ApiError(422, "VALIDATION", "Unknown change type");

        const bankLineIds = change.bankLineIds || [];
        const bookEntryIds = change.bookEntryIds || [];
        if (!bankLineIds.length || !bookEntryIds.length) throw new ApiError(422, "VALIDATION", "A match needs at least one bank line and one book entry");
        if (bankLineIds.length > 1 && bookEntryIds.length > 1) throw new ApiError(422, "VALIDATION", "Many-to-many matches are not allowed");
        if (new Set(bankLineIds).size !== bankLineIds.length || new Set(bookEntryIds).size !== bookEntryIds.length) throw new ApiError(422, "VALIDATION", "Duplicate id in match");

        const lineRecords = bankLineIds.map(id => lines.get(id));
        const bookRecords = bookEntryIds.map(id => book.get(id));
        if (lineRecords.includes(undefined) || bookRecords.includes(undefined)) throw new ApiError(422, "VALIDATION", "Unknown bank line or book entry");

        [...lineRecords, ...bookRecords].forEach(record => {
            checkVersion(record, change.expectedVersions);
            if (record.matchId) conflicts.add(record.id);
        });
        bookRecords.forEach(entry => { if (entry.status !== "posted") conflicts.add(entry.id); });

        const directions = new Set([...lineRecords.map(line => line.direction), ...bookRecords.map(entry => (entry.type === "debit" ? "in" : "out"))]);
        if (directions.size !== 1) throw new ApiError(422, "DIRECTION_MISMATCH", "Bank lines and book entries must move money the same way");
        const bankTotal = lineRecords.reduce((sum, line) => sum + toPaise(line.amount), 0);
        const bookTotal = bookRecords.reduce((sum, entry) => sum + toPaise(entry.amount), 0);
        if (bankTotal !== bookTotal) throw new ApiError(422, "AMOUNT_MISMATCH", "Matched amounts must be equal");

        const id = `MT-${String(nextMatch++).padStart(5, "0")}`;
        const match = { id, bankLineIds, bookEntryIds, createdBy: "you", createdAt: new Date().toISOString() };
        matches.set(id, match);
        created.push(match);
        [...lineRecords, ...bookRecords].forEach(record => { record.matchId = id; record.touched = true; });
    }

    if (conflicts.size) throw new ApiError(409, "CONFLICT", "Some records were changed by someone else", { conflicts: [...conflicts] });
    if (dryRun) return null;

    const touched = { bankLines: [], bookEntries: [] };
    for (const line of lines.values()) if (line.touched) { delete line.touched; line.version += 1; touched.bankLines.push({ id: line.id, version: line.version, matchId: line.matchId }); }
    for (const entry of book.values()) if (entry.touched) { delete entry.touched; entry.version += 1; touched.bookEntries.push({ id: entry.id, version: entry.version, matchId: entry.matchId }); }
    state.bankLines = state.bankLines.map(line => lines.get(line.id));
    state.book = state.book.map(entry => book.get(entry.id));
    state.matches = [...matches.values()];
    state.nextMatch = nextMatch;
    return { created, removedMatchIds: removed, records: touched };
};

export const api = {
    getBankAccount: () => request("getBankAccount", {}, () => ACCOUNT),

    // Returns { entries, nextCursor }. Pass nextCursor back to get the next page; null means no more pages.
    // Each entry: { id, postedAt, type, amount, chequeNo, narration, status, version, matchId }
    // amount is a string in rupees. status is "posted", "draft" or "cancelled".
    listBookEntries: ({ cursor = null, limit = 50 } = {}) =>
        request("listBookEntries", { cursor, limit }, () => {
            const { items, nextCursor } = page(state.book, bookKey, cursor, limit);
            return { entries: items, nextCursor };
        }),

    // Returns { lines, nextCursor }. Each line: { id, date, narration, ref, direction, amount, importId, version, matchId }
    listBankLines: ({ cursor = null, limit = 50 } = {}) =>
        request("listBankLines", { cursor, limit }, () => {
            const { items, nextCursor } = page(state.bankLines, lineKey, cursor, limit);
            return { lines: items, nextCursor };
        }),

    // payload: { importKey, fileName, lines: [{ date: "YYYY-MM-DD", narration, ref, direction: "in"|"out", amount: "1234.50" }] }
    // A request with an importKey that was already processed returns the original result with replayed: true.
    importBankLines: payload =>
        request("importBankLines", payload, () => {
            const { importKey, fileName = "", lines } = payload || {};
            if (!importKey) throw new ApiError(422, "VALIDATION", "importKey is required");
            if (state.imports.has(importKey)) return { ...state.imports.get(importKey), replayed: true };
            if (!Array.isArray(lines) || lines.length === 0) throw new ApiError(422, "VALIDATION", "At least one line is required");
            lines.forEach((line, index) => {
                if (!DATE.test(line?.date || "")) throw new ApiError(422, "VALIDATION", `Line ${index + 1}: invalid date`);
                if (line.direction !== "in" && line.direction !== "out") throw new ApiError(422, "VALIDATION", `Line ${index + 1}: invalid direction`);
                if (!(toPaise(line.amount) > 0)) throw new ApiError(422, "VALIDATION", `Line ${index + 1}: invalid amount`);
            });
            const importId = `IMP-${state.nextImport++}`;
            const lineIds = lines.map(line => {
                const id = `BL-${String(state.nextLine++).padStart(5, "0")}`;
                state.bankLines.push({ id, date: line.date, narration: String(line.narration ?? ""), ref: String(line.ref ?? ""), direction: line.direction, amount: String(line.amount), importId, version: 1, matchId: null });
                return id;
            });
            const result = { importId, fileName, lineIds };
            state.imports.set(importKey, result);
            return result;
        }),

    // Returns [{ id, bankLineIds, bookEntryIds, createdBy, createdAt }]
    listMatches: () => request("listMatches", {}, () => state.matches),

    // payload: { requestId, changes: [
    //   { type: "match", bankLineIds: [...], bookEntryIds: [...], expectedVersions: { [recordId]: version } },
    //   { type: "unmatch", matchId, expectedVersions: { [recordId]: version } } ] }
    // expectedVersions must list every bank line and book entry the change touches.
    // Changes are applied in order, all together or not at all. A 409 error has details.conflicts: [ids].
    // On success returns { created: [match], removedMatchIds: [id], records: { bankLines: [{ id, version, matchId }], bookEntries: [...] } }.
    // A request with a requestId that was already applied returns the original result with replayed: true.
    saveMatches: payload =>
        request("saveMatches", payload, () => {
            const { requestId = null, changes } = payload || {};
            if (requestId && state.saveRequests.has(requestId)) return { ...state.saveRequests.get(requestId), replayed: true };
            if (!Array.isArray(changes) || changes.length === 0) throw new ApiError(422, "VALIDATION", "At least one change is required");
            applyChanges(changes, { dryRun: true });
            const result = applyChanges(changes, { dryRun: false });
            if (requestId) state.saveRequests.set(requestId, result);
            return result;
        }),
};

// Test helpers. Use these in your tests and to simulate slow, failing or concurrent work.
export const mockControl = {
    reset,
    // ms can be a number or a function: args => ms
    setLatency: (endpoint, ms) => { state.latency[endpoint] = ms; },
    setAllLatency: ms => { Object.keys(state.latency).forEach(key => { state.latency[key] = ms; }); },
    // mode: "network", an HTTP status such as 500, or "commit_then_timeout" (importBankLines and saveMatches)
    failNext: (endpoint, mode) => { (state.failures[endpoint] ||= []).push(mode); },
    // Another user matches records, bypassing version checks.
    otherUserMatch: ({ bankLineIds, bookEntryIds }) => {
        const records = [...bankLineIds.map(findLine), ...bookEntryIds.map(findBook)];
        if (records.includes(undefined)) throw new Error("Unknown id");
        if (records.some(record => record.matchId)) throw new Error("Already matched");
        const id = `MT-${String(state.nextMatch++).padStart(5, "0")}`;
        state.matches.push({ id, bankLineIds, bookEntryIds, createdBy: "another user", createdAt: new Date().toISOString() });
        records.forEach(record => { record.matchId = id; record.version += 1; });
        return id;
    },
    otherUserUnmatch: matchId => {
        const match = state.matches.find(row => row.id === matchId);
        if (!match) throw new Error("Unknown match");
        [...match.bankLineIds.map(findLine), ...match.bookEntryIds.map(findBook)].forEach(record => { record.matchId = null; record.version += 1; });
        state.matches = state.matches.filter(row => row.id !== matchId);
    },
    // Another user cancels a book entry that is not matched.
    cancelBookEntry: id => {
        const entry = findBook(id);
        if (!entry || entry.matchId) throw new Error("Entry is unknown or matched");
        entry.status = "cancelled";
        entry.version += 1;
    },
    // Another user posts a new book entry. Returns its id.
    postBookEntry: ({ postedAt, type, amount, chequeNo = null, narration = "" }) => {
        const id = `BE-${String(state.nextEntry++).padStart(4, "0")}`;
        state.book.push({ id, postedAt, type, amount: String(amount), chequeNo, narration, status: "posted", version: 1, matchId: null });
        return id;
    },
    getBookEntry: id => clone(findBook(id)),
    getBankLines: () => clone(state.bankLines),
    getMatches: () => clone(state.matches),
    getCallCount: endpoint => state.calls[endpoint] || 0,
};
