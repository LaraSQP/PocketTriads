// ============================================================
// Sharing progressions
// ============================================================

// True while a dialog is up, so the page shortcuts stay quiet
function IsDialogOpen()
{
	return document.querySelector( 'dialog[open]' ) !== null;
}

// Shows a list with checkboxes, items are { label, note, isChecked }
// Gives back the positions of the ticked ones, or null when cancelled
function ChooseFromList( title, action, items )
{
	const dialog = document.getElementById( 'choose-dialog' );
	const list   = document.getElementById( 'choose-list' );
	const all    = document.getElementById( 'choose-all' );
	const ok     = document.getElementById( 'choose-ok' );

	document.getElementById( 'choose-title' ).textContent = title;

	ok.textContent = action;

	list.replaceChildren();

	// All is pointless with a single box
	all.parentElement.hidden = ( items.length < 2 );

	const boxes = items.map( ( { label, note, isChecked } ) =>
	{
		const row = MakeElement( 'label', 'choose-row' );
		const box = document.createElement( 'input' );

		box.type    = 'checkbox';
		box.checked = isChecked;

		row.append( box, MakeElement( 'span', '', label ), MakeElement( 'span', 'choose-note', note ) );
		list.appendChild( row );

		return box;
	} );

	const ShowAll = () => all.checked = boxes.every( box => box.checked );

	list.onchange = ShowAll;
	all.onchange  = () => boxes.forEach( box => box.checked = all.checked );

	ShowAll();

	// Escape leaves this empty, so an old answer is not used again
	dialog.returnValue = '';
	dialog.showModal();

	return new Promise( resolve =>
	{
		dialog.onclose = () =>
		{
			const ticked = boxes.flatMap( ( box, index ) => ( box.checked === true ) ? [ index ] : [] );

			resolve( ( dialog.returnValue === 'ok' ) ? ticked : null );
		};
	} );
}

// The last word of the tab title, so the number is written in one place only
function GetVersion()
{
	return document.title.split( ' ' ).pop().replace( /^v/i, '' );
}

// The file contents, with one progression per line
function FileText( data )
{
	// A practice file has no progressions to lay out
	if( data.progressions === undefined )
	{
		return JSON.stringify( data, null, '\t' );
	}

	const lines = data.progressions.map( ( { name, text } ) =>
		`\t\t{ "name": ${JSON.stringify( name )}, "text": ${JSON.stringify( text )} }` );

	const rest = JSON.stringify( { ...data, progressions: [] }, null, '\t' );

	// A function keeps any $ in a name from being read as a replace code
	const contents = rest.replace( '"progressions": []', () => `"progressions": [\n${lines.join( ',\n' )}\n\t]` );

	// Puts each list of true and false values on one line, such as one drum of the pattern
	return contents.replace( /\[\n\s*((?:(?:true|false),?\n\s*)+)\]/g,
		( match, values ) => `[ ${values.trim().replace( /\s+/g, ' ' )} ]` );
}

// The local date and time, for file names that sort in order
function Timestamp()
{
	const now = new Date();
	const Pad = ( number ) => String( number ).padStart( 2, '0' );

	const date = `${now.getFullYear()}-${Pad( now.getMonth() + 1 )}-${Pad( now.getDate() )}`;
	const time = `${Pad( now.getHours() )}-${Pad( now.getMinutes() )}-${Pad( now.getSeconds() )}`;

	return `${date}_${time}`;
}

// Offers the browser a file to download
function DownloadFile( data, name )
{
	const link = document.createElement( 'a' );

	link.href     = URL.createObjectURL( new Blob( [ FileText( data ) ], { type: 'application/json' } ) );
	link.download = name;

	link.click();

	setTimeout( () => URL.revokeObjectURL( link.href ), 1000 );    // gives the download time to start
}

// The message shown after an import
function AddedSummary( names )
{
	const word = ( names.length === 1 ) ? 'progression'         : 'progressions';
	const list = ( names.length > 0 ) ? `\n\n${names.join( '\n' )}` : '';

	return `Added ${names.length} ${word}${list}`;
}

async function ShareProgressions()
{
	if( savedProgressions.length === 0 )
	{
		alert( 'There are no saved progressions to share' );
		return;
	}

	if( isPlaying === true )
	{
		TogglePlay();
	}

	const sorted = [ ...savedProgressions ].sort( CompareNames );

	const items = sorted.map( progression =>
		( { label: progression.name, note: progression.text, isChecked: ( progression === savedProgressions[ currentIndex ] ) } ) );

	const ticked = await ChooseFromList( 'Progressions to export', 'Export', items );

	if( ( ticked === null ) || ( ticked.length === 0 ) )
	{
		return;
	}

	const data = {
		app          : STORAGE_KEY,
		version      : GetVersion(),
		progressions : ticked.map( index => sorted[ index ] ),
	};

	DownloadFile( data, `${STORAGE_KEY}-progressions-${Timestamp()}.json` );
}

// Two progressions with the same signature play the same chords for the same bars
function ChordSignature( text )
{
	const { chords, errors } = ReadProgression( text );

	if( ( chords.length === 0 ) || ( errors.length > 0 ) )
	{
		return text.trim();
	}

	const parts = [];

	for( const chord of chords )
	{
		// A numeral is kept relative to the key, so the selected key does not matter
		const root     = ( chord.isRoman === true ) ? `r${( chord.root - rootNote + 12 ) % 12}` : chord.root;
		const previous = parts[ parts.length - 1 ];

		const sound = `${root}:${chord.third}`;

		// Writing C C is the same as writing Cx2
		if( previous?.sound === sound )
		{
			previous.bars += chord.bars;
		}
		else
		{
			parts.push( { sound, bars: chord.bars } );
		}
	}

	return parts.map( part => `${part.sound}x${part.bars}` ).join( ' ' );
}

// The name without the (2) that may have been added to it
function BaseName( name )
{
	return name.replace( / \(\d+\)$/, '' );
}

// Adds what is new, asks about the doubtful ones, returns the names that were added
async function AddProgressions( incoming )
{
	const known    = [ ...savedProgressions ];
	const fresh    = [];
	const doubtful = [];

	for( const progression of [ ...incoming ].sort( CompareNames ) )
	{
		const { name, text } = progression;
		const signature      = ChordSignature( text );
		const twins          = known.filter( other => ChordSignature( other.text ) === signature );

		// Same chords and same name, so it is already here
		if( twins.some( twin => BaseName( twin.name ) === BaseName( name ) ) === true )
		{
			continue;
		}

		const isNameTaken = known.some( other => other.name === name );

		if( twins.length > 0 )
		{
			doubtful.push( { progression, label: name, note: `same chords as your ${twins[ 0 ].name}`, isChecked: false } );
		}
		else if( isNameTaken === true )
		{
			doubtful.push( { progression, label: name, note: 'name already used with other chords', isChecked: true } );
		}
		else
		{
			fresh.push( progression );
		}

		known.push( progression );
	}

	if( doubtful.length > 0 )
	{
		const ticked = await ChooseFromList( 'Also add these?', 'Add', doubtful );

		fresh.push( ...( ticked ?? [] ).map( index => doubtful[ index ].progression ) );
	}

	const names = [];

	fresh.sort( CompareNames );

	for( const { name, text } of fresh )
	{
		const newName = UniqueName( name );

		savedProgressions.push( { name: newName, text } );

		names.push( newName );
	}

	return names;
}

async function ImportProgressions( file )
{
	let data = null;

	try
	{
		data = JSON.parse( await file.text() );
	}
	catch { }

	if( data?.app !== STORAGE_KEY )
	{
		alert( 'That file is not from Pocket Triads' );
		return;
	}

	if( isPlaying === true )
	{
		TogglePlay();
	}

	const added = await AddProgressions( CleanProgressions( data.progressions ) );

	if( added.length > 0 )
	{
		RenderProgressionList();
		MarkChanged();
	}

	alert( AddedSummary( added ) );
}

function ConnectShareControls()
{
	const picker = document.getElementById( 'share-file' );

	OnClick( 'share-button', ShareProgressions );
	OnClick( 'receive-button', () => picker.click() );

	picker.addEventListener( 'change', () =>
	{
		if( picker.files[ 0 ] !== undefined )
		{
			ImportProgressions( picker.files[ 0 ] );
		}

		picker.value = '';    // so the same file can be chosen again
	} );
}
