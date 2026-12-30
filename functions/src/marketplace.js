const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { check, fields, caller, local } = require("./common");
const verification = require("./verification");

const operations = new Map();
function register(name, role, handler, required = [], optional = []) {
  operations.set(name, { role, handler, required, optional });
}
register("verificationStatus", "student", verification.status);
register("submitId", "student", verification.submit, ["image"]);
register("myVerificationAudit", "student", verification.audits, [], ["cursor"]);
register("reviewQueue", "admin", verification.queue, [], ["cursor"]);
register("reviewImage", "admin", verification.reviewImage, ["studentUid", "submissionId"]);
register("decideVerification", "admin", verification.decide,
  ["studentUid","submissionId","decision"], ["rejectionReasonCode","rejectionExplanation"]);

const listings = require("./listings");
const content = ["title","description","categoryId","type"];
register("createDraft", "student", listings.draft, content, ["pricePesewas"]);
register("editListing", "student", listings.edit, ["listingId",...content], ["pricePesewas"]);
register("addListingImage", "student", listings.addImage, ["listingId","image"]);
register("publishListing", "student", listings.publish, ["listingId"]);
register("closeListing", "student", listings.close, ["listingId"]);
register("removeListing", "admin", listings.remove, ["listingId","removalReasonCode"], ["removalNote"]);
register("browse", "student", listings.browse, [], ["categoryId","cursor"]);
register("myListings", "student", listings.mine, [], ["cursor"]);
register("listing", "student", listings.detail, ["listingId"]);
register("listingImage", "student", listings.photo, ["listingId","imageId"]);

const messaging = require("./messaging");
register("startConversation", "student", messaging.start, ["listingId"]);
register("sendMessage", "student", messaging.send, ["conversationId","text"]);
register("inbox", "student", messaging.inbox, [], ["cursor"]);
register("messages", "student", messaging.messages, ["conversationId"], ["cursor"]);

const reports = require("./reports");
register("submitReport", "student", reports.submit, ["targetType","targetId","reasonCode"], ["explanation"]);
register("myReports", "student", reports.mine, [], ["cursor"]);
register("reportQueue", "admin", reports.queue, [], ["cursor"]);
register("decideReport", "admin", reports.decide, ["reportId","status"], ["resolutionNote"]);

const account = require("./account");
register("requestDeletion", "account", account.requestDeletion);
register("deletionStatus", "account", account.status);
register("deletionQueue", "admin", account.queue, [], ["cursor"]);
register("processDeletion", "admin", account.processDeletion, ["studentUid"]);

async function dispatch(request) {
  fields(request.data, ["action", "input"]);
  const { action, input } = request.data;
  const operation = operations.get(action);
  check(operation);
  fields(input, operation.required, operation.optional);
  const ctx = await caller(request, operation.role);
  return operation.handler(ctx, input);
}

exports.marketplace = onCall(async request => {
  try {
    return await dispatch(request);
  } catch (error) {
    if (error instanceof HttpsError) throw error;
    console.error("Marketplace operation failed", { code: "operation-failed" });
    throw new HttpsError("internal", "Operation unavailable. Check status before retrying.");
  }
});
exports.maintainVerification = onSchedule("every 15 minutes", async () => verification.maintain(local()));
