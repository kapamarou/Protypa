import { accountDetailsSchema, pickAccountDetails, schoolAfmPatchError, profileFormPatch } from "./account-details";

describe("account detail validation", () => {
  it("accepts and normalizes Greek billing details", () => {
    expect(accountDetailsSchema.parse({ afm: " 123456783 ", address: " Οδός 1 ", city: "Αθήνα", doy: "" }))
      .toEqual({ afm: "123456783", address: "Οδός 1", city: "Αθήνα", doy: null });
  });
  it("rejects invalid checksum, postcode, telephone and empty name", () => {
    for (const fields of [{ afm: "123456789" }, { afm: "000000000" }, { postal_code: "ABCDE" }, { postal_code: "123" }, { mobile: "123" }, { mobile: "abcdefghij" }, { contact_person: " " }]) {
      expect(accountDetailsSchema.safeParse(fields).success).toBe(false);
    }
  });
  it("rejects malformed tax numbers and contact email", () => {
    expect(accountDetailsSchema.safeParse({ afm: "12A456789" }).success).toBe(false);
    expect(accountDetailsSchema.safeParse({ contact_email: "invalid" }).success).toBe(false);
  });
  it("rejects role, id, onboarding and financial-field injection", () => {
    for (const field of ["id", "is_admin", "account_type", "onboarding_complete", "expires_at", "terms_accepted_at", "role", "package_id", "package_type", "purchases", "subscription", "user_id", "max_students"]) {
      expect(accountDetailsSchema.safeParse({ [field]: true }).success).toBe(false);
    }
  });
  it("identifies the field in length validation messages", () => {
    for (const [field, label] of [["address", "Διεύθυνση"], ["city", "Πόλη"], ["doy", "ΔΟΥ"]]) {
      const result = accountDetailsSchema.safeParse({ [field]: "a".repeat(251) });
      expect(result.success).toBe(false);
      if (!result.success) expect(result.error.issues[0]?.message).toContain(label);
    }
  });
  it("does not include company-only fields for parents", () => {
    expect(pickAccountDetails({ afm: "123456783", legal_name: "School", subjects: ["greek"], id: "other" }, "parent"))
      .toEqual({ afm: "123456783" });
  });
  it("preserves intentional null and false values but excludes undefined", () => {
    expect(pickAccountDetails({ afm: null, city: undefined, marketing_opt_in: false }, "school"))
      .toEqual({ afm: null, marketing_opt_in: false });
  });
});

test('school AFM cannot be explicitly cleared, but legacy partial updates remain possible', () => {
  expect(schoolAfmPatchError({afm: null})).not.toBeNull();
  expect(schoolAfmPatchError({afm: ''})).not.toBeNull();
  expect(schoolAfmPatchError({afm: '123456789'})).not.toBeNull();
  expect(schoolAfmPatchError({afm: '123456783'})).toBeNull();
  expect(schoolAfmPatchError({city: 'QA'})).toBeNull();
});

 describe("profile form progressive school updates", () => {
  it("omits an empty AFM when none was previously stored", () => {
    for (const original of [null, undefined, "", "  "]) {
      const fields = profileFormPatch({afm: "  ", phone: "2101234567", address: "QA"}, "school", original);
      expect(fields).toEqual({phone: "2101234567", address: "QA"});
      expect(schoolAfmPatchError(fields)).toBeNull();
    }
  });
  it("does not silently omit an attempt to clear an existing AFM", () => {
    expect(schoolAfmPatchError(profileFormPatch({afm: ""}, "school", "123456783"))).not.toBeNull();
  });
  it("preserves invalid nonempty and valid AFM edits for validation", () => {
    expect(schoolAfmPatchError(profileFormPatch({afm: "123456789"}, "school", null))).not.toBeNull();
    expect(schoolAfmPatchError(profileFormPatch({afm: "123456783"}, "school", null))).toBeNull();
  });
  it("does not change parent clearing semantics", () => {
    expect(profileFormPatch({afm: ""}, "parent", "123456783")).toEqual({afm: ""});
  });
});
