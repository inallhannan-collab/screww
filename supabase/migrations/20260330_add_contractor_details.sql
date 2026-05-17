-- Adding detailed contractor professional fields
ALTER TABLE public.contractor_profiles 
ADD COLUMN IF NOT EXISTS address TEXT,
ADD COLUMN IF NOT EXISTS city TEXT,
ADD COLUMN IF NOT EXISTS aadhar_number TEXT,
ADD COLUMN IF NOT EXISTS reference_details TEXT;

-- Update handle_new_user function to handle mandatory professional details
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER SET search_path = public
AS $$
DECLARE
  target_role app_role;
BEGIN
  -- Extract role from metadata, default to 'homeowner'
  target_role := (new.raw_user_meta_data->>'role')::app_role;
  IF target_role IS NULL THEN
    target_role := 'homeowner';
  END IF;

  -- Create basic profile
  INSERT INTO public.profiles (id, full_name, email, phone, location)
  VALUES (
    new.id,
    new.raw_user_meta_data->>'full_name',
    new.email,
    new.raw_user_meta_data->>'phone',
    new.raw_user_meta_data->>'location'
  );

  -- Create user role
  INSERT INTO public.user_roles (user_id, role)
  VALUES (new.id, target_role);

  -- If contractor, create detailed profile entry
  IF target_role = 'contractor' THEN
    INSERT INTO public.contractor_profiles (
      user_id, 
      business_name, 
      category, 
      years_experience,
      address,
      city,
      aadhar_number,
      reference_details,
      approval_status
    )
    VALUES (
      new.id,
      COALESCE(new.raw_user_meta_data->>'business_name', 'My Business'),
      (COALESCE(new.raw_user_meta_data->>'category', 'general'))::contractor_category,
      (COALESCE(new.raw_user_meta_data->>'years_experience', '0'))::integer,
      new.raw_user_meta_data->>'address',
      new.raw_user_meta_data->>'city',
      new.raw_user_meta_data->>'aadhar_number',
      new.raw_user_meta_data->>'reference_details',
      'pending'
    );
  END IF;

  -- If supplier, create detailed profile entry
  IF target_role = 'supplier' THEN
    INSERT INTO public.supplier_profiles (
      user_id, 
      business_name, 
      phone,
      location,
      approval_status
    )
    VALUES (
      new.id,
      COALESCE(new.raw_user_meta_data->>'business_name', 'My Shop'),
      new.raw_user_meta_data->>'phone',
      new.raw_user_meta_data->>'location',
      'pending'
    );
  END IF;

  RETURN new;
END;
$$;
