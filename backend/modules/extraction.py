
import re

from modules.nlp import normalize_text


def extract_claims(message):
    original_message = message
    message = message.lower()

    claims = {
        "salary": None,
        "company_name": None,
        "whatsapp_number": [],
        "urgent_hiring": False,
        "guaranteed_job": False,
        "salary_normalized": None,
        "salary_period": None,
        "registration_fee": False,
        "application_fee": False,
        "processing_fee": False,
        "security_deposit": False,
        "job_role": None,
        "email": [],
        "location": None,
        "url": []
    }

    # Extract company name
    company = re.search(
        r'\b([A-Z][A-Za-z0-9&.,]*(?:\s+[A-Z][A-Za-z0-9&.,]*){0,5})\s+'
        r'(?:is hiring|is recruiting|is looking for|hiring|recruiting)\b',
        original_message
    )

    if company:
        company_name = company.group(1).strip()

        generic_names = {"urgent", "immediate", "we", "we are"}

        if company_name.lower() not in generic_names:
            claims["company_name"] = company_name

    labeled_company = re.search(
        r"\b(?:company|employer)\s*(?:name)?\s*[:=-]\s*([^,\n.;]+)",
        original_message,
        re.IGNORECASE,
    )
    if labeled_company:
        claims["company_name"] = labeled_company.group(1).strip()

    # Extract salary
    salary = re.search(
        r'(?:salary|ctc|stipend|compensation|vetan|tankhwa|tankha|वेतन|तनख्वाह|तनख़्वाह)\s*(?:is|of|:|है|का)?\s*'
        r'((?:(?:rs\.?|inr|₹)\s*)?\d[\d,]*(?:\.\d+)?\s*'
        r'(?:lpa|lakhs?|lacs?|k|thousand|hazaar|हज़ार|हजार|लाख)?\s*'
        r'(?:per month|/month|pm|monthly|per year|/year|yearly|annual|per mahina|mahina|mahine|महीने|मासिक|प्रति माह|प्रतिमाह|सालाना|प्रतिवर्ष)?)',
        message
    )

    if salary:
        claims["salary"] = salary.group(1)

        salary_text = salary.group(1)

        if any(term in salary_text for term in ("lpa", "per year", "/year", "yearly", "annual", "सालाना", "प्रतिवर्ष")):
            claims["salary_period"] = "yearly"

        elif any(term in salary_text for term in ("per month", "/month", "monthly", "pm", "mahina", "mahine", "महीने", "मासिक", "प्रति माह", "प्रतिमाह")):
            claims["salary_period"] = "monthly"

        amount_match = re.search(r'[\d,]+(?:\.\d+)?', salary_text)

        if amount_match:
            amount = float(normalize_text(amount_match.group()).replace(",", ""))

            if "lpa" in salary_text or "लाख" in salary_text:
                amount = amount * 100000
            elif any(unit in salary_text for unit in ("lakh", "lac")):
                amount = amount * 100000
            elif any(unit in salary_text for unit in ("k", "hazaar", "thousand", "हज़ार", "हजार")):
                amount = amount * 1000

            claims["salary_normalized"] = round(amount)

    # Detect registration fee
    negative_terms = (
        "no registration fee",
        "no registration charges",
        "do not charge",
        "does not charge",
        "not required",
        "free of cost",
        "never pay",
        "do not pay",
        "don't pay",
        "avoid paying",
        "registration fee nahi",
        "registration fee mat",
        "registration charges nahi",
    )

    registration_statements = re.split(r"(?<=[.!?;।])\s+|\n+", message)
    for statement in registration_statements:
        has_registration_fee = any(
            phrase in statement
            for phrase in (
                "registration fee",
                "registration charges",
                "registration ke liye",
                "registration karne ke liye",
                "panjikaran shulk",
                "पंजीकरण शुल्क",
                "रजिस्ट्रेशन फीस",
            )
        )
        if not has_registration_fee:
            continue
        if not any(term in statement for term in negative_terms) and not re.search(
            r"(?:nahi|mat|na)\s+(?:dena|do|bhejna)|नहीं\s+देना",
            statement,
        ):
            claims["registration_fee"] = True
            break
        if re.search(
            r"\b(?:but|however|except)\b.*"
            r"(?:\b(?:pay|payable|required|must|deposit|charge)\b.*"
            r"\bregistration (?:fee|charges)\b|"
            r"\bregistration (?:fee|charges)\b.*"
            r"\b(?:pay|payable|required|must|deposit|charge)\b)",
            statement,
        ):
            claims["registration_fee"] = True
            break

    # Detect application fee
    positive_application_terms = (
        "pay application fee",
        "pay the application fee",
        "must pay",
        "application fee of",
        "application charges of",
    )

    negative_application_terms = (
        "no application fee",
        "no application charges",
        "application fee not required",
        "application fee is not required",
        "do not charge any application fee",
        "does not charge any application fee",
    )

    has_application_fee = (
        "application fee" in message
        or "application charges" in message
        or "aavedan shulk" in message
        or "आवेदन शुल्क" in message
    )

    has_positive_payment = any(
        term in message for term in positive_application_terms
    )

    has_negative_statement = any(
        term in message for term in negative_application_terms
    )

    if has_application_fee and (
        has_positive_payment
        or (
            not has_negative_statement
            and not re.search(r"(?:nahi|mat)\s+(?:dena|do)|नहीं\s+देना", message)
        )
    ):
        claims["application_fee"] = True

    # Detect processing fee
    positive_processing_terms = (
        "pay processing fee",
        "pay the processing fee",
        "must pay",
        "processing fee of",
        "processing charges of",
    )

    negative_processing_terms = (
        "no processing fee",
        "no processing charges",
        "processing fee not required",
        "processing fee is not required",
        "do not charge any processing fee",
        "does not charge any processing fee",
    )

    has_processing_fee = (
        "processing fee" in message
        or "processing charges" in message
        or "prakriya shulk" in message
        or "प्रोसेसिंग शुल्क" in message
    )

    has_positive_payment = any(
        term in message for term in positive_processing_terms
    )

    has_negative_statement = any(
        term in message for term in negative_processing_terms
    )

    if has_processing_fee and (
        has_positive_payment
        or (
            not has_negative_statement
            and not re.search(r"(?:nahi|mat)\s+(?:dena|do)|नहीं\s+देना", message)
        )
    ):
        claims["processing_fee"] = True

    # Detect security deposit
    negative_security_terms = (
        "no security deposit",
        "without security deposit",
        "security deposit not required",
        "security deposit is not required",
        "do not require security deposit",
        "does not require security deposit",
    )

    if (
        (
            "security deposit" in message
            or "suraksha jama" in message
            or "सिक्योरिटी डिपॉजिट" in message
        )
        and not any(term in message for term in negative_security_terms)
        and not re.search(r"(?:nahi|mat)\s+(?:dena|do)|नहीं\s+देना", message)
    ):
        claims["security_deposit"] = True

    # Extract WhatsApp numbers
    whatsapp_numbers = re.findall(
        r'(?i)(?:whatsapp|wa\.me|whats app)'
        r'[^+\d]{0,15}(\+?\d[\d\s()-]{7,18}\d)',
        original_message
    )

    claims["whatsapp_number"] = [
        number.strip().rstrip(".,;)")
        for number in whatsapp_numbers
    ]

    # Extract URLs
    urls = re.findall(r'https?://[^\s]+', message)

    if urls:
        claims["url"] = [
            url.rstrip(".,;)")
            for url in urls
        ]

    # Extract email addresses
    emails = re.findall(
        r'\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b',
        message
    )

    claims["email"] = emails

    # Extract location
    locations = [
        "bhopal",
        "indore",
        "jabalpur",
        "gwalior",
        "delhi",
        "mumbai",
        "pune",
        "bangalore",
        "hyderabad",
        "chennai",
        "noida",
        "gurgaon",
        "भोपाल",
        "इंदौर",
        "दिल्ली",
        "मुंबई",
        "पुणे",
        "जयपुर",
        "लखनऊ",
    ]

    for location in locations:
        if location in message:
            claims["location"] = location
            break

    # Extract job role
    roles = {
        "software engineer": ["software engineer", "software engineers", "सॉफ्टवेयर इंजीनियर"],
        "data analyst": ["data analyst", "data analysts", "डेटा विश्लेषक"],
        "python developer": ["python developer", "python developers", "पाइथन डेवलपर", "पायथन डेवलपर"],
        "web developer": ["web developer", "web developers", "वेब डेवलपर"],
        "machine learning engineer": [
            "machine learning engineer",
            "machine learning engineers"
        ],
        "hr executive": ["hr executive", "hr executives", "एचआर एग्जीक्यूटिव"],
        "data entry operator": [
            "data entry operator",
            "data entry operators",
            "डेटा एंट्री ऑपरेटर",
        ],
        "data scientist": ["data scientist", "data scientists", "डेटा साइंटिस्ट"],
        "ai engineer": ["ai engineer", "ai engineers", "एआई इंजीनियर"],
        "java developer": ["java developer", "java developers", "जावा डेवलपर"],
        "full stack developer": [
            "full stack developer",
            "full stack developers"
        ],
        "cybersecurity analyst": [
            "cybersecurity analyst",
            "cybersecurity analysts"
        ],
    }

    for role, variations in roles.items():
        if any(variation in message for variation in variations):
            claims["job_role"] = role
            break

    # Detect urgent hiring claims
    urgent_terms = (
        "urgent hiring",
        "immediate joining",
        "apply immediately",
        "limited vacancies",
        "hurry up",
        "turant joining",
        "jaldi apply",
        "सीमित रिक्तियां",
        "तुरंत जॉइनिंग",
    )

    claims["urgent_hiring"] = any(
        term in message for term in urgent_terms
    )

    # Detect guaranteed job claims
    guaranteed_terms = (
        "100% job guarantee",
        "guaranteed job",
        "job guaranteed",
        "confirmed selection",
        "sure shot selection",
        "100% naukri guarantee",
        "pakki naukri",
        "नौकरी की गारंटी",
        "पक्की नौकरी",
    )

    claims["guaranteed_job"] = any(
        term in message for term in guaranteed_terms
    )

    return claims
