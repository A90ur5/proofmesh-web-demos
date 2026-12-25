theorem two_even (n : Int) (h : n % 2 = 0) : 2 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 2 * k := ⟨n / 2, by omega⟩
  exact ⟨16 * k ^ 5 - k, by grind⟩
theorem two_odd (n : Int) (h : n % 2 = 1) : 2 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 2 * k + 1 := ⟨n / 2, by omega⟩
  exact ⟨16 * k ^ 5 + 40 * k ^ 4 + 40 * k ^ 3 + 20 * k ^ 2 + 4 * k, by grind⟩
theorem dvd_two (n : Int) : 2 ∣ n ^ 5 - n := by
  have h : n % 2 = 0 ∨ n % 2 = 1 := by omega
  rcases h with h | h
  · exact two_even n h
  · exact two_odd n h
theorem three_mod0 (n : Int) (h : n % 3 = 0) : 3 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 3 * k := ⟨n / 3, by omega⟩
  exact ⟨81 * k ^ 5 - k, by grind⟩
theorem three_mod1 (n : Int) (h : n % 3 = 1) : 3 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 3 * k + 1 := ⟨n / 3, by omega⟩
  exact ⟨81 * k ^ 5 + 135 * k ^ 4 + 90 * k ^ 3 + 30 * k ^ 2 + 4 * k, by grind⟩
theorem three_mod2 (n : Int) (h : n % 3 = 2) : 3 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 3 * k + 2 := ⟨n / 3, by omega⟩
  exact ⟨81 * k ^ 5 + 270 * k ^ 4 + 360 * k ^ 3 + 240 * k ^ 2 + 79 * k + 10, by grind⟩
theorem dvd_three (n : Int) : 3 ∣ n ^ 5 - n := by
  have h : n % 3 = 0 ∨ n % 3 = 1 ∨ n % 3 = 2 := by omega
  rcases h with h | h | h
  · exact three_mod0 n h
  · exact three_mod1 n h
  · exact three_mod2 n h
theorem glue_six (a : Int) (h2 : 2 ∣ a) (h3 : 3 ∣ a) : 6 ∣ a := by omega
theorem dvd_six (n : Int) : 6 ∣ n ^ 5 - n :=
  glue_six _ (dvd_two n) (dvd_three n)
theorem five_mod0 (n : Int) (h : n % 5 = 0) : 5 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 5 * k := ⟨n / 5, by omega⟩
  exact ⟨625 * k ^ 5 - k, by grind⟩
theorem five_mod1 (n : Int) (h : n % 5 = 1) : 5 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 5 * k + 1 := ⟨n / 5, by omega⟩
  exact ⟨625 * k ^ 5 + 625 * k ^ 4 + 250 * k ^ 3 + 50 * k ^ 2 + 4 * k, by grind⟩
theorem five_mod2 (n : Int) (h : n % 5 = 2) : 5 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 5 * k + 2 := ⟨n / 5, by omega⟩
  exact ⟨625 * k ^ 5 + 1250 * k ^ 4 + 1000 * k ^ 3 + 400 * k ^ 2 + 79 * k + 6, by grind⟩
theorem five_mod3 (n : Int) (h : n % 5 = 3) : 5 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 5 * k + 3 := ⟨n / 5, by omega⟩
  exact ⟨625 * k ^ 5 + 1875 * k ^ 4 + 2250 * k ^ 3 + 1350 * k ^ 2 + 404 * k + 48, by grind⟩
theorem five_mod4 (n : Int) (h : n % 5 = 4) : 5 ∣ n ^ 5 - n := by
  obtain ⟨k, rfl⟩ : ∃ k, n = 5 * k + 4 := ⟨n / 5, by omega⟩
  exact ⟨625 * k ^ 5 + 2500 * k ^ 4 + 4000 * k ^ 3 + 3200 * k ^ 2 + 1279 * k + 204, by grind⟩
theorem dvd_five (n : Int) : 5 ∣ n ^ 5 - n := by
  have h : n % 5 = 0 ∨ n % 5 = 1 ∨ n % 5 = 2 ∨ n % 5 = 3 ∨ n % 5 = 4 := by omega
  rcases h with h | h | h | h | h
  · exact five_mod0 n h
  · exact five_mod1 n h
  · exact five_mod2 n h
  · exact five_mod3 n h
  · exact five_mod4 n h
theorem glue_thirty (a : Int) (h6 : 6 ∣ a) (h5 : 5 ∣ a) : 30 ∣ a := by omega
theorem pow_five_sub_self (n : Int) : 30 ∣ n ^ 5 - n :=
  glue_thirty _ (dvd_six n) (dvd_five n)
#print axioms pow_five_sub_self
-- infoview states
example (n : Int) : 2 ∣ n ^ 5 - n := by
  trace_state
  have h : n % 2 = 0 ∨ n % 2 = 1 := by omega
  trace_state
  rcases h with h | h
  trace_state
  · trace_state
    exact two_even n h
  · trace_state
    exact two_odd n h
  done
